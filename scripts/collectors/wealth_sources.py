"""Low frequency evidence for the research center. Preserve vintage dates on failure."""
import csv
import io
import json
import math
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

COMPANIES = {"MSFT": "0000789019", "GOOGL": "0001652044", "AMZN": "0001018724", "META": "0001326801"}
FRED = ("FYPUGDA188S", "FYFSGDA188S", "FYFRGDA188S", "FYOIGDA188S", "FYFSD", "FYONET",
        "OPHNFB", "CPIAUCSL", "PCOPPUSDM", "IPG2211S")
REGIONS = {"99996": "全球", "19992": "欧洲", "41408": "中国内地", "42609": "日本",
           "42005": "中国香港", "29998": "加拿大", "43001": "韩国", "46019": "新加坡",
           "42102": "印度", "30309": "巴西", "60089": "澳大利亚", "59994": "非洲"}
TIC = "https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table"
MSPD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/debt/mspd/mspd_table_3_market"
SEC = "https://data.sec.gov/api/xbrl/companyfacts/CIK"


def number(x):
    try:
        v = float(x)
        return v if math.isfinite(v) else None
    except (ValueError, TypeError):
        return None


def annual(doc, ticker, through):
    """Only values reported for a fiscal year in that year's filing, all USD billions."""
    if int(doc["cik"]) != int(COMPANIES[ticker]):
        raise ValueError("Wrong company")
    tags = {
        "capex": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"],
        "cash": ["NetCashProvidedByUsedInOperatingActivities"],
        "profit": ["OperatingIncomeLoss"],
        "sales": ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"],
        "dep": ["Depreciation", "DepreciationDepletionAndAmortization"],
    }
    facts, periods = doc["facts"]["us-gaap"], {}
    for field, concepts in tags.items():
        for tag in concepts:
            for r in facts.get(tag, {}).get("units", {}).get("USD", []):
                if (r.get("form") != "10-K" or r.get("fp") != "FY" or not r.get("start")
                        or not r["end"] <= r["filed"] <= through or int(r["end"][:4]) != r["fy"]
                        or not 345 <= (date.fromisoformat(r["end"]) - date.fromisoformat(r["start"])).days <= 380):
                    continue
                period = periods.setdefault((r["end"], r["accn"]), dict(end=r["end"], filed=r["filed"],
                                                                           accession=r["accn"]))
                if number(r["val"]) is not None and field not in period:
                    period[field] = round(r["val"] / 1e9, 4)
                    if field == "dep" and tag != "Depreciation":
                        period["includes_amortization"] = True
    results = {}
    for (day, _), row in sorted(periods.items()):
        if all(k in row for k in ("capex", "cash", "profit", "sales")) and row["capex"] > 0 and row["sales"] > 0:
            row["fcf"] = round(row["cash"] - row["capex"], 4)
            results[day] = row
    return list(results.values())[-10:]


def tic_table(text, prefix, through):
    """TIC SLT tables 1/2. Net transactions are separate from valuation effects."""
    start = text.index("country\tcountry_code\tdate\t")
    result = {}
    for r in csv.DictReader(io.StringIO(text[start:]), delimiter="\t"):
        key, month = r["country_code"], r["date"]
        if key not in REGIONS or not month or not re.fullmatch(r"\d{4}-\d\d", month) or not "2023-02" <= month < through[:7]:
            continue
        fields = ["total_net", "total_valchg", "total_pos", "eqty_net"]
        if prefix == "for":
            fields.append("treas_net")
        values = [number(r[prefix + "_lt_" + f]) for f in fields]
        if values[0] is None:
            continue
        if month in result.setdefault(key, {}):
            raise ValueError("Duplicate TIC observation")
        result[key][month] = [round(x / 1000, 4) if x is not None else None for x in values]
    return result


def flows(first, second, through):
    inbound = tic_table(first, "for", through)
    outbound = tic_table(second, "us", through)
    rows = {}
    for key in REGIONS:
        shared = sorted(inbound[key].keys() & outbound[key].keys())
        rows[key] = [[m, *inbound[key][m], *outbound[key][m]] for m in shared[-84:]]
    end = rows["99996"][-1][0]
    if any(not r or r[-1][0] != end for r in rows.values()):
        raise ValueError("Inconsistent TIC release")
    return {"regions": REGIONS, "rows": rows, "date": end}


def maturity(doc):
    """Use actual outstanding amounts, excluding total rows and reopened issues without a balance."""
    rows = doc["data"]
    if len(rows) != doc["meta"]["total-count"]:
        raise ValueError("Incomplete debt schedule")
    day = rows[0]["record_date"]
    profile = [0.] * 5
    total = None
    for row in rows:
        if row["record_date"] != day:
            raise ValueError("Mixed statements")
        amount = number(row["outstanding_amt"])
        if row["security_class1_desc"] == "Total Marketable":
            total = amount
        if not amount or row["maturity_date"] in ("null", None):
            continue
        years = (date.fromisoformat(row["maturity_date"]) - date.fromisoformat(day)).days / 365.25
        if years > 0:
            profile[sum(years > k for k in [1, 3, 5, 10])] += amount / 1000
    if not total or not .995 <= sum(profile)*1000/total <= 1.001:
        raise ValueError("Unreconciled maturity totals")
    return dict(date=day, buckets=[round(x, 2) for x in profile], total=round(total/1000, 2))


def fred_rows(text, code, through):
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    rows = []
    for row in reader:
        day = row.get("observation_date") or row["DATE"]
        value = number(row[code])
        if value is not None and ("1990" if code.startswith("FY") else "2010") <= day <= through:
            date.fromisoformat(day)
            if rows and rows[-1][0] >= day:
                raise ValueError("Unordered observations")
            rows.append([day, value])
    return rows


def get(url):
    import requests
    from collectors.sec_13f import SEC_HEADERS
    res = requests.get(url, timeout=(4, 13), headers=SEC_HEADERS if url.startswith(SEC) else {})
    res.raise_for_status()
    return res.content.decode("utf-8-sig", errors="replace")


def collect(prior, through, force=False, fetch=get):
    today = date.fromisoformat(through)
    previous = prior.get("sources", {})
    saved = {}
    def load(key):
        if key in COMPANIES:
            result = annual(json.loads(fetch(SEC + COMPANIES[key] + ".json")), key, through)
            if len(result) < 3:
                raise ValueError("Insufficient annual filings")
            return result, result[-1]["end"]
        if key == "TIC":
            result = flows(fetch(TIC + "1.txt"), fetch(TIC + "2.txt"), through)
            return result, result["date"]
        if key == "MSPD":
            day = json.loads(fetch(MSPD + "?sort=-record_date&page[size]=1"))["data"][0]["record_date"]
            date.fromisoformat(day)
            result = maturity(json.loads(fetch(MSPD + "?filter=record_date:eq:" + day + "&page[size]=5000")))
            return result, result["date"]
        values = fred_rows(fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + key), key, through)
        if len(values) < 6:
            raise ValueError("Insufficient FRED data")
        return values, values[-1][0]

    def single(key):
        old = previous.get(key, {})
        interval = 1 if old.get("state") != "ok" else (7 if key in COMPANIES or key.startswith("FY") else 1)
        checked = old.get("checked")
        if not force and checked and 0 <= (today - date.fromisoformat(checked)).days < interval:
            return old
        try:
            values, end = load(key)
            if end < old.get("date", "") or end > through:
                raise ValueError("Date regression")
            prior_rows = old.get("values", [])
            if key == "TIC":
                for region, series in prior_rows.get("rows", {}).items() if prior_rows else []:
                    if len(values["rows"][region]) < len(series):
                        raise ValueError("Incomplete TIC history")
            if isinstance(values, list) and len(values) < len(prior_rows):
                raise ValueError("Truncated series")
            return dict(date=end, checked=through, retrieved=through, state="ok", values=values)
        except Exception as exc:
            print(f"[wealth] {key} {type(exc).__name__} using prior={bool(old.get('values'))}")
            return dict(old, checked=through, state="cached" if old.get("values") else "missing")

    keys = [*COMPANIES, "MSPD", "TIC", *FRED]
    with ThreadPoolExecutor(max_workers=3) as pool:
        for key, result in zip(keys, pool.map(single, keys)):
            saved[key] = result
    return saved
