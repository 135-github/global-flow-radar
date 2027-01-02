"""Global Core Holdings Fundamental Quality Collector (SEC EDGAR CompanyFacts API).

Provides transparent, official US-GAAP 5-year fundamental checks (Free Cash Flow,
ROE, Stock Buybacks + Dividends Shareholder Return) for top US look-through holdings
inside the user's QDII index funds (S&P 500 / Nasdaq 100), so look-through tables
never treat core US holdings as a black box.
"""
from __future__ import annotations

import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Dict, List, Optional

SEC_USER_AGENT = "GlobalFlowRadar/33.0 (personal-research; contact@local.invalid)"
SEC_FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"

# Official SEC CIK registry for core US index heavyweights (S&P 500 / Nasdaq 100)
US_CORE_CIKS: Dict[str, Dict[str, str]] = {
    "AAPL": {"cik": "0000320193", "name": "苹果 (Apple)"},
    "MSFT": {"cik": "0000789019", "name": "微软 (Microsoft)"},
    "NVDA": {"cik": "0001045810", "name": "英伟达 (NVIDIA)"},
    "AMZN": {"cik": "0001018724", "name": "亚马逊 (Amazon)"},
    "META": {"cik": "0001326801", "name": "Meta Platforms"},
    "GOOGL": {"cik": "0001652044", "name": "Alphabet（谷歌母公司）"},
    "AVGO": {"cik": "0001730168", "name": "博通 (Broadcom)"},
    "TSLA": {"cik": "0001318605", "name": "特斯拉 (Tesla)"},
    "COST": {"cik": "0000909832", "name": "好市多 (Costco)"},
    "LLY": {"cik": "0000059478", "name": "礼来 (Eli Lilly)"},
    "BRK.B": {"cik": "0001067983", "name": "伯克希尔 (Berkshire)"},
    "JPM": {"cik": "0000019617", "name": "摩根大通 (JPMorgan)"},
    "V": {"cik": "0001403161", "name": "Visa"},
    "WMT": {"cik": "0000104169", "name": "沃尔玛 (Walmart)"},
    "NFLX": {"cik": "0001065280", "name": "奈飞 (Netflix)"},
    "ORCL": {"cik": "0001341439", "name": "甲骨文 (Oracle)"},
}


def _http_get_sec(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": SEC_USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def _extract_annual_map(us_gaap: Dict[str, Any], tags: List[str], *, flow: bool = True) -> Dict[int, float]:
    """Extract latest 10-K annual USD value per fiscal year across preferred XBRL tags."""
    by_year: Dict[int, tuple] = {}
    for tag in tags:
        node = us_gaap.get(tag)
        if not isinstance(node, dict):
            continue
        rows = (node.get("units") or {}).get("USD") or []
        for item in rows:
            if item.get("form") not in ("10-K", "10-K/A"):
                continue
            val = item.get("val")
            end = str(item.get("end") or "")
            filed = str(item.get("filed") or "")
            if not isinstance(val, (int, float)) or len(end) < 4:
                continue
            if flow:
                start = str(item.get("start") or "")
                if len(start) < 10 or len(end) < 10:
                    continue
                # Accept full fiscal year durations (~300 to 380 days)
                try:
                    y0, m0, d0 = int(start[:4]), int(start[5:7]), int(start[8:10])
                    y1, m1, d1 = int(end[:4]), int(end[5:7]), int(end[8:10])
                    approx_days = (y1 - y0) * 365 + (m1 - m0) * 30 + (d1 - d0)
                    if not (300 <= approx_days <= 390):
                        continue
                except ValueError:
                    continue
            fy = int(end[:4])
            # Prefer earlier tag in priority list only if same year/filed, else newest filing
            prev = by_year.get(fy)
            if prev is None or filed > prev[0]:
                by_year[fy] = (filed, float(val))
        if len(by_year) >= 4:
            break
    return {yr: v for yr, (_, v) in by_year.items()}


def parse_sec_company_facts(ticker: str, cik: str, name: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    us_gaap = ((payload or {}).get("facts") or {}).get("us-gaap") or {}
    if not us_gaap:
        return None
    rev = _extract_annual_map(
        us_gaap,
        [
            "RevenueFromContractWithCustomerExcludingAssessedTax",
            "Revenues",
            "SalesRevenueNet",
            "RevenueFromContractWithCustomerIncludingAssessedTax",
        ],
    )
    ni = _extract_annual_map(us_gaap, ["NetIncomeLoss", "ProfitLoss"])
    ocf = _extract_annual_map(
        us_gaap,
        [
            "NetCashProvidedByUsedInOperatingActivities",
            "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
        ],
    )
    capex = _extract_annual_map(
        us_gaap,
        [
            "PaymentsToAcquirePropertyPlantAndEquipment",
            "PaymentsToAcquireProductiveAssets",
            "CapitalExpendituresIncurredButNotYetPaid",
        ],
    )
    buybacks = _extract_annual_map(
        us_gaap,
        ["PaymentsForRepurchaseOfCommonStock", "PaymentsForRepurchaseOfEquity"],
    )
    dividends = _extract_annual_map(
        us_gaap,
        ["PaymentsOfDividendsCommonStock", "PaymentsOfDividends"],
    )
    equity = _extract_annual_map(
        us_gaap,
        ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
        flow=False,
    )

    common_years = sorted(y for y in ocf if y in ni)[-5:]
    if len(common_years) < 3:
        return None

    fcf_by_year = {}
    for y in common_years:
        c_val = abs(capex.get(y, 0.0))
        fcf_by_year[y] = ocf[y] - c_val

    latest_fy = common_years[-1]
    latest_fcf = fcf_by_year[latest_fy]
    latest_rev = rev.get(latest_fy)
    latest_ni = ni.get(latest_fy)
    latest_eq = equity.get(latest_fy)
    latest_buyback = abs(buybacks.get(latest_fy, 0.0))
    latest_div = abs(dividends.get(latest_fy, 0.0))
    shareholder_return_b = round((latest_buyback + latest_div) / 1e9, 2) if (latest_buyback or latest_div) else None

    roe_pct = round(latest_ni / latest_eq * 100.0, 2) if (latest_ni is not None and latest_eq and latest_eq > 0) else None
    fcf_margin_pct = round(latest_fcf / latest_rev * 100.0, 2) if (latest_rev and latest_rev > 0) else None

    return {
        "code": ticker,
        "name": name,
        "source": "SEC EDGAR 10-K (XBRL)",
        "as_of_fy": str(latest_fy),
        "years_checked": len(common_years),
        "fcf_positive_years": sum(1 for y in common_years if fcf_by_year[y] > 0),
        "latest_fcf_b": round(latest_fcf / 1e9, 2),
        "fcf_margin_pct": fcf_margin_pct,
        "roe_pct": roe_pct,
        "shareholder_return_b": shareholder_return_b,
        "sec_url": f"https://www.sec.gov/edgar/browse/?CIK={cik}",
    }


def collect_global_quality(
    previous: Optional[Dict[str, Any]] = None,
    *,
    day: str = "",
    http_get: Callable[..., str] = _http_get_sec,
    registry: Dict[str, Dict[str, str]] = US_CORE_CIKS,
) -> Dict[str, Any]:
    """Fetch SEC EDGAR fundamentals for core US look-through holdings with cache retention."""
    prev_cards = (previous or {}).get("global_cards") or {}
    out: Dict[str, Any] = dict(prev_cards) if isinstance(prev_cards, dict) else {}

    def fetch_one(item):
        ticker, meta = item
        try:
            raw = json.loads(http_get(SEC_FACTS_URL.format(cik=meta["cik"]), timeout=12))
            parsed = parse_sec_company_facts(ticker, meta["cik"], meta["name"], raw)
            return ticker, parsed
        except Exception as exc:
            print(f"[global-quality] {ticker} {type(exc).__name__}", file=sys.stderr)
            return ticker, None

    with ThreadPoolExecutor(max_workers=3) as pool:
        for ticker, card in pool.map(fetch_one, registry.items()):
            if card:
                out[ticker] = card
    return out
