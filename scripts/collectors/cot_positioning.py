"""
Global Flow Radar V7.0 — Official CFTC Commitments of Traders (COT) Collector

Fetches weekly institutional futures positioning directly from CFTC's official
Public Reporting Environment (Socrata Open Data API, zero API key required):
  - Traders in Financial Futures (TFF, gpe5-46if):
      * 13874A: E-Mini S&P 500 (CME)
      * 209742: Nasdaq-100 Mini (CME)
      * 043602: 10Y US Treasury Note (CBOT)
      * 097741: Japanese Yen (CME)
      * 098662: US Dollar Index (ICE)
  - Disaggregated Commodities Futures Only (72hh-3qpy):
      * 088691: Gold (COMEX)
      * 067651: WTI Crude Oil (NYMEX)
      * 085692: Copper #1 (COMEX)

Computes exact institutional net positions, net % of Open Interest, 1W / 4W deltas,
and 3-year historical percentiles. Strictly neutral crowding labels; preserves prior
verified series cleanly on outage or date regression.
"""

from __future__ import annotations

import json
import math
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
SCHEMA_VERSION = 4
USER_AGENT = "GlobalFlowRadar/7.0 (https://github.com/135-github/global-flow-radar)"

CFTC_TFF_ENDPOINT = "https://publicreporting.cftc.gov/resource/gpe5-46if.json"
CFTC_DIS_ENDPOINT = "https://publicreporting.cftc.gov/resource/72hh-3qpy.json"
CFTC_VERIFY_URL = "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm"

TFF_CONTRACTS: List[Dict[str, str]] = [
    {"id": "SPX", "code": "13874A", "name": "标普 500 期货", "group": "美股指数", "exchange": "CME", "primary_role": "asset_mgr", "primary_label": "资管机构净持仓", "secondary_label": "杠杆基金净持仓"},
    {"id": "NDX", "code": "209742", "name": "纳斯达克 100 期货", "group": "美股指数", "exchange": "CME", "primary_role": "asset_mgr", "primary_label": "资管机构净持仓", "secondary_label": "杠杆基金净持仓"},
    {"id": "UST10Y", "code": "043602", "name": "美国 10 年国债期货", "group": "美债利率", "exchange": "CBOT", "primary_role": "lev_money", "primary_label": "杠杆基金净持仓", "secondary_label": "资管机构净持仓"},
    {"id": "JPY", "code": "097741", "name": "日元期货 (套息风向)", "group": "全球外汇", "exchange": "CME", "primary_role": "lev_money", "primary_label": "杠杆基金净持仓", "secondary_label": "资管机构净持仓"},
    {"id": "DXY", "code": "098662", "name": "美元指数期货", "group": "全球外汇", "exchange": "ICE", "primary_role": "lev_money", "primary_label": "杠杆基金净持仓", "secondary_label": "资管机构净持仓"},
]

DIS_CONTRACTS: List[Dict[str, str]] = [
    {"id": "GOLD", "code": "088691", "name": "COMEX 黄金期货", "group": "贵金属", "exchange": "COMEX", "primary_role": "m_money", "primary_label": "管理基金净持仓", "secondary_label": "产业套保净持仓"},
    {"id": "WTI", "code": "067651", "name": "NYMEX WTI 原油", "group": "能源", "exchange": "NYMEX", "primary_role": "m_money", "primary_label": "管理基金净持仓", "secondary_label": "产业套保净持仓"},
    {"id": "COPPER", "code": "085692", "name": "COMEX 铜期货 (周期锚)", "group": "工业金属", "exchange": "COMEX", "primary_role": "m_money", "primary_label": "管理基金净持仓", "secondary_label": "产业套保净持仓"},
]

ALL_CONTRACTS = TFF_CONTRACTS + DIS_CONTRACTS
STALE_LIMIT_DAYS = 18  # CFTC publishes weekly (Tuesday snapshot released Friday afternoon US time)


def _safe_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return None if (math.isnan(val) or math.isinf(val)) else float(val)
    s = str(val).strip().replace(",", "")
    if not s or s.lower() in ("nan", "none", "null", "."):
        return None
    try:
        out = float(s)
        return None if (math.isnan(out) or math.isinf(out)) else out
    except ValueError:
        return None


def _http_get_text(url: str, headers: Optional[Dict[str, str]] = None, timeout: int = 20) -> str:
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    try:
        import requests  # type: ignore

        resp = requests.get(url, headers=hdrs, timeout=timeout)
        resp.raise_for_status()
        return resp.text
    except ImportError:
        req = urllib.request.Request(url, headers=hdrs)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read().decode("utf-8", errors="replace")


def _get_with_retry(http_get: Callable[..., str], url: str, timeout: int = 22, retries: int = 2) -> str:
    last_err: Optional[Exception] = None
    for attempt in range(retries):
        try:
            return http_get(url, timeout=timeout)
        except Exception as exc:
            last_err = exc
            if attempt + 1 >= retries:
                raise
    raise last_err  # pragma: no cover


def _percentile(values: List[float], current: float) -> Optional[float]:
    clean = [v for v in values if v is not None and math.isfinite(v)]
    if len(clean) < 12 or current is None or not math.isfinite(current):
        return None
    return round(sum(1 for v in clean if v <= current) / len(clean) * 100.0, 1)


def classify_cot_crowding(pct_3y: Optional[float]) -> Tuple[str, str]:
    """Strictly neutral statistical positioning bucket (zero directional advice)."""
    if pct_3y is None:
        return "样本不足", "missing"
    if pct_3y >= 85.0:
        return "3年极高分位 (≥85%)", "high"
    if pct_3y >= 65.0:
        return "3年偏高分位 (65–85%)", "mid"
    if pct_3y <= 15.0:
        return "3年极低分位 (≤15%)", "low"
    if pct_3y <= 35.0:
        return "3年偏低分位 (15–35%)", "neutral"
    return "3年中性分位 (35–65%)", "neutral"


def _build_contract_entry(spec: Dict[str, str], raw_rows: List[Dict[str, Any]], kind: str) -> Optional[Dict[str, Any]]:
    by_date: Dict[str, List[Any]] = {}
    for r in raw_rows:
        d = str(r.get("report_date_as_yyyy_mm_dd") or "")[:10]
        if len(d) != 10 or d[4] != "-" or d[7] != "-":
            continue
        oi = _safe_float(r.get("open_interest_all"))
        if oi is None or oi <= 0:
            continue
        if kind == "tff":
            am_l = _safe_float(r.get("asset_mgr_positions_long"))
            am_s = _safe_float(r.get("asset_mgr_positions_short"))
            lm_l = _safe_float(r.get("lev_money_positions_long"))
            lm_s = _safe_float(r.get("lev_money_positions_short"))
            if am_l is None or am_s is None or lm_l is None or lm_s is None:
                continue
            am_net = int(round(am_l - am_s))
            lm_net = int(round(lm_l - lm_s))
            primary_net = am_net if spec["primary_role"] == "asset_mgr" else lm_net
            secondary_net = lm_net if spec["primary_role"] == "asset_mgr" else am_net
        else:
            mm_l = _safe_float(r.get("m_money_positions_long_all"))
            mm_s = _safe_float(r.get("m_money_positions_short_all"))
            pm_l = _safe_float(r.get("prod_merc_positions_long"))
            pm_s = _safe_float(r.get("prod_merc_positions_short"))
            if mm_l is None or mm_s is None or pm_l is None or pm_s is None:
                continue
            primary_net = int(round(mm_l - mm_s))
            secondary_net = int(round(pm_l - pm_s))
        net_oi_pct = round(primary_net / oi * 100.0, 2)
        by_date[d] = [d, primary_net, secondary_net, int(round(oi)), net_oi_pct]

    if len(by_date) < 12:
        return None

    rows = [by_date[d] for d in sorted(by_date.keys())][-265:]
    latest = rows[-1]
    prev_1w = rows[-2]
    prev_4w = rows[-5] if len(rows) >= 5 else rows[0]
    oi_pcts_3y = [r[4] for r in rows[-156:]]
    pct_3y = _percentile(oi_pcts_3y, latest[4])
    zone_label, zone_level = classify_cot_crowding(pct_3y)

    return {
        "id": spec["id"],
        "code": spec["code"],
        "name": spec["name"],
        "group": spec["group"],
        "exchange": spec["exchange"],
        "report_type": "TFF" if kind == "tff" else "Disaggregated",
        "primary_label": spec["primary_label"],
        "secondary_label": spec["secondary_label"],
        "fields": ["date", "primary_net", "secondary_net", "open_interest", "net_oi_pct"],
        "as_of": latest[0],
        "latest": {
            "date": latest[0],
            "primary_net": latest[1],
            "secondary_net": latest[2],
            "open_interest": latest[3],
            "net_oi_pct": latest[4],
            "chg_1w": latest[1] - prev_1w[1],
            "chg_4w": latest[1] - prev_4w[1],
            "chg_1w_oi_pct": round(latest[4] - prev_1w[4], 2),
            "percentile_3y": pct_3y,
            "zone_label": zone_label,
            "zone_level": zone_level,
        },
        "rows": rows,
    }


def fetch_cftc_batch(
    endpoint: str,
    specs: List[Dict[str, str]],
    kind: str,
    start_date: str,
    http_get: Callable[..., str] = _http_get_text,
) -> Dict[str, Dict[str, Any]]:
    """Fetch all contracts for one CFTC report type in a single Socrata query."""
    codes_sql = ",".join(f"'{s['code']}'" for s in specs)
    if kind == "tff":
        select_cols = (
            "cftc_contract_market_code,report_date_as_yyyy_mm_dd,open_interest_all,"
            "asset_mgr_positions_long,asset_mgr_positions_short,"
            "lev_money_positions_long,lev_money_positions_short"
        )
    else:
        select_cols = (
            "cftc_contract_market_code,report_date_as_yyyy_mm_dd,open_interest_all,"
            "m_money_positions_long_all,m_money_positions_short_all,"
            "prod_merc_positions_long,prod_merc_positions_short"
        )
    params = {
        "$select": select_cols,
        "$where": f"cftc_contract_market_code in ({codes_sql}) AND report_date_as_yyyy_mm_dd >= '{start_date}T00:00:00.000'",
        "$order": "report_date_as_yyyy_mm_dd ASC",
        "$limit": "5000",
    }
    url = f"{endpoint}?{urllib.parse.urlencode(params)}"
    rows = json.loads(_get_with_retry(http_get, url, timeout=22))
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for r in rows or []:
        code = str(r.get("cftc_contract_market_code") or "").strip()
        if code:
            grouped.setdefault(code, []).append(r)

    out: Dict[str, Dict[str, Any]] = {}
    for spec in specs:
        entry = _build_contract_entry(spec, grouped.get(spec["code"], []), kind)
        if entry:
            out[spec["id"]] = entry
    return out


def collect_cftc_cot(
    previous_cot: Optional[Dict[str, Any]] = None,
    *,
    collected_at: Optional[datetime] = None,
    http_get: Callable[..., str] = _http_get_text,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    now_dt = collected_at or datetime.now(BJT)
    ref_date = now_dt.date()
    start_5y = (ref_date - timedelta(days=365 * 5 + 30)).isoformat()

    fresh_map: Dict[str, Dict[str, Any]] = {}
    for endpoint, specs, kind in (
        (CFTC_TFF_ENDPOINT, TFF_CONTRACTS, "tff"),
        (CFTC_DIS_ENDPOINT, DIS_CONTRACTS, "dis"),
    ):
        try:
            fresh_map.update(fetch_cftc_batch(endpoint, specs, kind, start_5y, http_get=http_get))
        except Exception as exc:
            print(f"[cot] {kind} batch warning: {exc}")

    prev_contracts = {c["id"]: c for c in ((previous_cot or {}).get("contracts") or []) if isinstance(c, dict) and c.get("id")}
    contracts_out: List[Dict[str, Any]] = []
    ok_count = 0
    stale_count = 0
    missing_ids: List[str] = []

    for spec in ALL_CONTRACTS:
        cid = spec["id"]
        fresh = fresh_map.get(cid)
        prev = prev_contracts.get(cid)
        prev_as_of = (prev or {}).get("as_of")
        fresh_as_of = (fresh or {}).get("as_of")

        if fresh and fresh_as_of and (not prev_as_of or fresh_as_of >= prev_as_of):
            lag = (ref_date - date.fromisoformat(fresh_as_of)).days
            st = "stale" if lag > STALE_LIMIT_DAYS else "ok"
            fresh["status"] = st
            contracts_out.append(fresh)
            if st == "ok":
                ok_count += 1
            else:
                stale_count += 1
        elif prev and prev_as_of:
            kept = dict(prev)
            kept["status"] = "stale"
            contracts_out.append(kept)
            stale_count += 1
        else:
            missing_ids.append(cid)

    latest_as_of = max((c["as_of"] for c in contracts_out if c.get("as_of")), default=None)
    total = len(ALL_CONTRACTS)
    if ok_count == total:
        status = "ok"
    elif ok_count == 0 and stale_count == 0:
        status = "missing"
    elif missing_ids:
        status = "partial"
    else:
        status = "stale"

    missing_fields: List[str] = []
    if missing_ids:
        missing_fields.append(f"缺失合约({','.join(missing_ids)})")
    if stale_count:
        missing_fields.append(f"沿用缓存/滞后({stale_count}项)")

    fetched_iso = now_dt.isoformat(timespec="seconds")
    cot_payload = {
        "updated_at": fetched_iso,
        "as_of": latest_as_of,
        "status": status,
        "frequency": "weekly",
        "frequency_label": "周频",
        "authority": "美国商品期货交易委员会 (CFTC Public Reporting API)",
        "verify_url": CFTC_VERIFY_URL,
        "coverage": {"ok": ok_count, "stale": stale_count, "missing": len(missing_ids), "total": total},
        "contracts": contracts_out,
    }
    cot_meta = {
        "name": f"CFTC 官方期货持仓报告 COT ({ok_count}/{total} 合约正常)",
        "status": status,
        "missing_fields": missing_fields,
        "as_of": latest_as_of,
        "fetched_at": fetched_iso,
        "coverage": cot_payload["coverage"],
    }
    return cot_payload, cot_meta
