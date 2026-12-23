#!/usr/bin/env python3
"""
Global Flow Radar V13.0 — Official SEC EDGAR 13F-HR Holdings & Berkshire Cash/T-Bills Collector

Connects exclusively to free, official U.S. SEC EDGAR JSON/XML APIs (`data.sec.gov` & `www.sec.gov`):
  1. Tracks quarterly Form 13F-HR holdings & QoQ share changes for 4 iconic institutional investors:
       - Berkshire Hathaway (Warren Buffett, CIK 0001067983)
       - Bridgewater Associates (Ray Dalio / All-Weather, CIK 0001350694)
       - Himalaya Capital (Li Lu, CIK 0001709323)
       - Scion Asset Management (Michael Burry, CIK 0001649339)
  2. Extracts Berkshire Hathaway's official quarterly Cash + Short-Term U.S. Treasury Bills
     directly from SEC EDGAR XBRL CompanyFacts (`CIK0001067983.json`) for verifiable macro liquidity tracking.
  3. Zero fabrication: if SEC EDGAR is temporarily unreachable or rate-limited, gracefully retains
     the previous verified snapshot and marks freshness transparently.
"""

from __future__ import annotations

import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
SEC_HEADERS = {
    "User-Agent": "GlobalFlowRadar/13.0 (open-source-research; contact: radar@global-flow-radar.local)",
    "Accept-Encoding": "gzip, deflate",
}

TRACKED_MANAGERS: List[Dict[str, str]] = [
    {
        "id": "berkshire",
        "name": "伯克希尔·哈撒韦 (Berkshire Hathaway)",
        "manager": "巴菲特团队",
        "style": "长期价值 + 巨额美债现金安全垫",
        "cik": "0001067983",
    },
    {
        "id": "bridgewater",
        "name": "桥水基金 (Bridgewater Associates)",
        "manager": "全天候宏观对冲",
        "style": "全球风险平价与大类 ETF 配置",
        "cik": "0001350694",
    },
    {
        "id": "himalaya",
        "name": "喜马拉雅资本 (Himalaya Capital)",
        "manager": "李录",
        "style": "深度价值高集中度跨市场持股",
        "cik": "0001709323",
    },
    {
        "id": "scion",
        "name": "Scion Asset Management",
        "manager": "Michael Burry",
        "style": "逆向宏观与高集中度错杀标的",
        "cik": "0001649339",
    },
]


def _sec_get(url: str, timeout: int = 16) -> str:
    try:
        import requests  # type: ignore

        resp = requests.get(url, headers=SEC_HEADERS, timeout=timeout)
        resp.raise_for_status()
        return resp.text
    except ImportError:
        import gzip

        req = urllib.request.Request(url, headers=SEC_HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            if resp.headers.get("Content-Encoding") == "gzip":
                raw = gzip.decompress(raw)
            return raw.decode("utf-8", errors="replace")


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def parse_13f_infotable_xml(xml_text: str) -> List[Dict[str, Any]]:
    """
    Parse official SEC Form 13F-HR XML information table into aggregated holdings by CUSIP.
    Note: SEC 13F XML `value` is reported in USD (since Jan 2023) or thousands of USD (pre-2023).
    We detect the scale cleanly from implied price per share (value / shares) when ambiguous.
    """
    if not xml_text or "<" not in xml_text:
        return []
    root = ET.fromstring(xml_text.strip())
    agg: Dict[str, Dict[str, Any]] = {}

    for elem in root.iter():
        if _strip_ns(elem.tag).lower() != "infotable":
            continue
        fields: Dict[str, str] = {}
        shares = 0.0
        put_call = ""
        for child in elem:
            cname = _strip_ns(child.tag).lower()
            if cname == "shrsorprnamt":
                for sub in child:
                    if _strip_ns(sub.tag).lower() == "sshprnamt":
                        try:
                            shares = float((sub.text or "0").replace(",", "").strip())
                        except ValueError:
                            shares = 0.0
            elif cname == "putcall":
                put_call = (child.text or "").strip().upper()
            else:
                fields[cname] = (child.text or "").strip()

        cusip = fields.get("cusip", "").upper()
        issuer = fields.get("nameofissuer", "").strip()
        if not cusip or not issuer:
            continue
        try:
            val_raw = float(fields.get("value", "0").replace(",", "").strip())
        except ValueError:
            val_raw = 0.0
        if val_raw <= 0:
            continue

        # Distinguish options (PUT/CALL) from common stock/ETF shares
        key = f"{cusip}:{put_call}" if put_call else cusip
        if key not in agg:
            agg[key] = {
                "cusip": cusip,
                "issuer": issuer,
                "title": fields.get("titleofclass", ""),
                "put_call": put_call,
                "value_raw": 0.0,
                "shares": 0.0,
            }
        agg[key]["value_raw"] += val_raw
        agg[key]["shares"] += shares

    items = list(agg.values())
    if not items:
        return []

    # Detect whether values are in exact USD (post-2023 SEC format) vs thousands of USD:
    # Check median implied price = value_raw / shares across common equity rows.
    implied = [x["value_raw"] / x["shares"] for x in items if x["shares"] > 100 and not x["put_call"]]
    implied.sort()
    med_px = implied[len(implied) // 2] if implied else 50.0
    # If median implied price < 1.5, values are clearly in thousands of USD -> multiply by 1000
    mult = 1000.0 if med_px < 1.5 else 1.0

    for x in items:
        x["value_usd"] = round(x["value_raw"] * mult, 2)
        del x["value_raw"]

    items.sort(key=lambda x: x["value_usd"], reverse=True)
    return items


def compare_13f_quarters(
    cur_holdings: List[Dict[str, Any]],
    prev_holdings: List[Dict[str, Any]],
    top_n: int = 12,
) -> Tuple[float, List[Dict[str, Any]]]:
    """Compute portfolio total USD value, weights, and QoQ share delta tags."""
    total_usd = sum(x["value_usd"] for x in cur_holdings)
    prev_map = {f"{x['cusip']}:{x.get('put_call', '')}" if x.get("put_call") else x["cusip"]: x for x in prev_holdings}

    top_rows: List[Dict[str, Any]] = []
    for x in cur_holdings[:top_n]:
        key = f"{x['cusip']}:{x.get('put_call', '')}" if x.get("put_call") else x["cusip"]
        prev = prev_map.get(key)
        weight_pct = round(100.0 * x["value_usd"] / total_usd, 2) if total_usd > 0 else 0.0
        if not prev:
            action = "NEW"
            action_cn = "新进"
            qoq_pct = None
        else:
            p_sh = float(prev.get("shares") or 0)
            c_sh = float(x.get("shares") or 0)
            if p_sh > 0:
                qoq_pct = round(100.0 * (c_sh - p_sh) / p_sh, 2)
                if qoq_pct >= 1.0:
                    action, action_cn = "INCREASED", "增持"
                elif qoq_pct <= -1.0:
                    action, action_cn = "REDUCED", "减持"
                else:
                    action, action_cn = "UNCHANGED", "持股不变"
            else:
                action, action_cn, qoq_pct = "UNCHANGED", "持平", 0.0

        top_rows.append({
            "cusip": x["cusip"],
            "issuer": x["issuer"],
            "title": x.get("title", ""),
            "put_call": x.get("put_call", ""),
            "value_b": round(x["value_usd"] / 1e9, 3),
            "weight_pct": weight_pct,
            "shares": int(round(x["shares"])),
            "action": action,
            "action_cn": action_cn,
            "qoq_shares_pct": qoq_pct,
        })
    return round(total_usd / 1e9, 2), top_rows


def extract_berkshire_cash_tbills(facts_json: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Extract Berkshire Hathaway's official quarterly balance-sheet metrics ($B) from SEC EDGAR
    XBRL CompanyFacts (`CIK0001067983.json`) up through the latest 10-Q / 10-K:
      - `cash_b`: Cash, Cash Equivalents & Restricted Cash
      - `debt_b`: Available-for-Sale Fixed-Maturity Debt Securities
      - `equity_b`: Public Equity Securities Fair Value (`EquitySecuritiesFvNi`)
      - `assets_b`: Consolidated Total Assets
      - `equity_assets_pct`: Equity Securities / Total Assets (%) — shows equity risk stance
      - `total_cash_tbills_b`: Cash + Fixed-Maturity Debt Securities reported in us-gaap
    """
    us_gaap = (facts_json.get("facts") or {}).get("us-gaap") or {}

    def latest_instant_by_end(tag_names: List[str]) -> Dict[str, float]:
        merged: Dict[str, Tuple[str, float]] = {}
        for tag in tag_names:
            units = (us_gaap.get(tag) or {}).get("units") or {}
            for rec in units.get("USD") or []:
                form = str(rec.get("form") or "")
                if form not in ("10-Q", "10-K"):
                    continue
                # Instant balance-sheet facts have no `start` date (or instant end date)
                if rec.get("start"):
                    continue
                end = str(rec.get("end") or "")[:10]
                filed = str(rec.get("filed") or "")[:10]
                val = rec.get("val")
                if len(end) != 10 or not isinstance(val, (int, float)) or val < 0:
                    continue
                prev = merged.get(end)
                if prev is None or filed > prev[0]:
                    merged[end] = (filed, float(val))
        return {k: v[1] for k, v in merged.items()}

    cash_map = latest_instant_by_end([
        "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
        "CashAndCashEquivalentsAtCarryingValue",
    ])
    debt_map = latest_instant_by_end([
        "AvailableForSaleSecuritiesDebtSecurities",
        "ShortTermInvestments",
    ])
    equity_map = latest_instant_by_end(["EquitySecuritiesFvNi"])
    assets_map = latest_instant_by_end(["Assets"])

    all_dates = sorted(d for d in (set(cash_map.keys()) | set(equity_map.keys())) if d in assets_map)
    series: List[Dict[str, Any]] = []
    for d in all_dates[-20:]:  # last 5 years of quarterly filings
        c_val = cash_map.get(d, 0.0)
        d_val = debt_map.get(d, 0.0)
        eq_val = equity_map.get(d, 0.0)
        tot_assets = assets_map.get(d, 0.0)
        if tot_assets <= 0 or (c_val <= 0 and eq_val <= 0):
            continue
        cash_debt = c_val + d_val
        series.append({
            "date": d,
            "cash_b": round(c_val / 1e9, 2),
            "debt_b": round(d_val / 1e9, 2),
            "total_cash_tbills_b": round(cash_debt / 1e9, 2),
            "equity_b": round(eq_val / 1e9, 2),
            "assets_b": round(tot_assets / 1e9, 2),
            "equity_assets_pct": round(100.0 * eq_val / tot_assets, 2) if eq_val > 0 else None,
            "cash_assets_pct": round(100.0 * cash_debt / tot_assets, 2) if cash_debt > 0 else None,
        })
    return series


def _find_13f_infotable_url(
    cik: str,
    accession: str,
    http_get: Callable[[str], str],
) -> Optional[str]:
    cik_int = str(int(cik))
    acc_nodash = accession.replace("-", "")
    idx_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/index.json"
    idx = json.loads(http_get(idx_url))
    items = ((idx.get("directory") or {}).get("item") or [])
    # Prefer XML files that are NOT primary_doc.xml (the infotable XML holds the holdings)
    xmls = [it.get("name", "") for it in items if str(it.get("name", "")).lower().endswith(".xml")]
    candidates = [x for x in xmls if "primary" not in x.lower()]
    if not candidates:
        candidates = xmls
    for name in candidates:
        low = name.lower()
        if any(k in low for k in ("info", "table", "13f", "form")):
            return f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/{name}"
    if candidates:
        return f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/{candidates[0]}"
    return None


def fetch_manager_13f(
    spec: Dict[str, str],
    http_get: Callable[[str], str] = _sec_get,
) -> Optional[Dict[str, Any]]:
    cik = spec["cik"]
    sub_url = f"https://data.sec.gov/submissions/CIK{cik}.json"
    sub = json.loads(http_get(sub_url))
    recent = ((sub.get("filings") or {}).get("recent") or {})
    forms = recent.get("form") or []
    accs = recent.get("accessionNumber") or []
    filed_dates = recent.get("filingDate") or []
    report_dates = recent.get("reportDate") or []

    filings: List[Tuple[str, str, str]] = []
    for i, fm in enumerate(forms):
        if fm == "13F-HR":
            filings.append((accs[i], report_dates[i] if i < len(report_dates) else "", filed_dates[i] if i < len(filed_dates) else ""))
        if len(filings) >= 2:
            break

    if not filings:
        return None

    cur_acc, cur_rep, cur_filed = filings[0]
    cur_xml_url = _find_13f_infotable_url(cik, cur_acc, http_get)
    if not cur_xml_url:
        return None
    cur_holdings = parse_13f_infotable_xml(http_get(cur_xml_url))
    if not cur_holdings:
        return None

    prev_holdings: List[Dict[str, Any]] = []
    prev_rep = ""
    if len(filings) >= 2:
        p_acc, prev_rep, _ = filings[1]
        try:
            p_url = _find_13f_infotable_url(cik, p_acc, http_get)
            if p_url:
                prev_holdings = parse_13f_infotable_xml(http_get(p_url))
        except Exception:
            prev_holdings = []

    total_b, top_rows = compare_13f_quarters(cur_holdings, prev_holdings, top_n=12)
    cik_int = str(int(cik))
    acc_nodash = cur_acc.replace("-", "")
    return {
        "id": spec["id"],
        "name": spec["name"],
        "manager": spec["manager"],
        "style": spec["style"],
        "cik": cik,
        "report_date": cur_rep,
        "prev_report_date": prev_rep,
        "filing_date": cur_filed,
        "total_value_b": total_b,
        "holdings_count": len(cur_holdings),
        "top_holdings": top_rows,
        "sec_url": f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_nodash}/",
    }


def collect_sec_13f(
    previous: Optional[Dict[str, Any]] = None,
    collected_at: Optional[datetime] = None,
    http_get: Callable[[str], str] = _sec_get,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Collect SEC EDGAR 13F-HR holdings & Berkshire XBRL cash/T-bills with graceful retention."""
    now = collected_at or datetime.now(BJT)
    gen_iso = now.strftime("%Y-%m-%dT%H:%M:%S+08:00")
    prev_managers = {m["id"]: m for m in (previous or {}).get("managers") or [] if m.get("id")}
    prev_cash = list((previous or {}).get("berkshire_cash_series") or [])

    managers: List[Dict[str, Any]] = []
    ok_count = 0
    errors: List[str] = []

    for spec in TRACKED_MANAGERS:
        try:
            rec = fetch_manager_13f(spec, http_get=http_get)
            if rec:
                managers.append(rec)
                ok_count += 1
            elif spec["id"] in prev_managers:
                managers.append(prev_managers[spec["id"]])
            time.sleep(0.15)  # Respect SEC EDGAR 10 req/sec fair-access policy
        except Exception as exc:
            errors.append(f"{spec['id']}: {type(exc).__name__}")
            if spec["id"] in prev_managers:
                managers.append(prev_managers[spec["id"]])

    cash_series: List[Dict[str, Any]] = []
    try:
        facts = json.loads(http_get("https://data.sec.gov/api/xbrl/companyfacts/CIK0001067983.json"))
        cash_series = extract_berkshire_cash_tbills(facts)
    except Exception as exc:
        errors.append(f"berkshire_xbrl: {type(exc).__name__}")
        cash_series = prev_cash

    if not cash_series and prev_cash:
        cash_series = prev_cash

    as_of = max([m.get("report_date") or "" for m in managers], default="") or (previous or {}).get("as_of") or now.strftime("%Y-%m-%d")
    status = "ok" if ok_count == len(TRACKED_MANAGERS) else ("partial" if managers else "missing")
    missing_fields = []
    if ok_count < len(TRACKED_MANAGERS):
        missing_fields.append(f"SEC 13F 实时拉取 {ok_count}/{len(TRACKED_MANAGERS)}")

    payload = {
        "schema_version": 4,
        "updated_at": gen_iso,
        "as_of": as_of,
        "source": "U.S. SEC EDGAR Official Form 13F-HR & XBRL CompanyFacts",
        "coverage": {"ok": len(managers), "total": len(TRACKED_MANAGERS), "live_ok": ok_count},
        "berkshire_cash_series": cash_series,
        "managers": managers,
    }
    meta = {
        "name": "SEC EDGAR 13F 顶级机构持仓 & 巴菲特现金水位",
        "status": status,
        "as_of": as_of,
        "fetched_at": gen_iso,
        "missing_fields": missing_fields,
    }
    return payload, meta
