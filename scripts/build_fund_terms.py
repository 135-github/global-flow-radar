"""Generate a dated public reference from archived fundf10 and Eastmoney pages.
Input files per public share class, no account or portfolio data:
  *.txt  plain text of fundf10.eastmoney.com/jjfl_CODE.html
  *.page plain text of fund.eastmoney.com/CODE.html
  *.nav  unexecuted fund.eastmoney.com/pingzhongdata/CODE.js
Optionally supply the check date (YYYY-MM-DD) after the NAV cutoff. In this mode read
*.checkfee and *.checknav HTML, a *.sina_nav date/value JSON and optional *.salescheck
workbooks. Fail before writing if the two NAV sources disagree.
"""
import json
from pathlib import Path
import re
import sys
from datetime import date, timedelta
from engines.discovery import plain, distributor_sheet
from engines.fund_compare import CODES, GROUPS, nav_history, anniversary, window


def fees(text):
    management = float(re.search(r"管理费率 ([\d.]+)%", text)[1])
    custody = float(re.search(r"托管费率 ([\d.]+)%", text)[1])
    tail = text.split('管理费率 ', 1)[1]
    service = tail.split("销售服务费率 ", 1)[1].split(' 注：', 1)[0]
    step = re.fullmatch(r"小于等于(365天|1年) ([\d.]+)% 大于\1 0.00%", service)
    rate = float(step[2] if step else re.fullmatch(r"([\d.]+)%（每年）", service)[1])
    sub = tail.split('申购费率 适用金额 ', 1)[1].split(' 友情提示', 1)[0]
    cap, standard = None, 0
    if sub != '费率 --- 0.00%':
        m = re.search(r"小于(\d+)万元 ([\d.]+)%", sub)
        cap, standard = int(m[1]), float(m[2])
    red = tail.split('赎回费率 适用期限 赎回费率 ', 1)[1].split(" 友情提示", 1)[0]
    tiers = []
    parts = re.findall(r"(?:^| )(\S+) ([\d.]+)%", red)
    assert red == " ".join(f"{label} {pct}%" for label, pct in parts)
    for x, (label, pct) in enumerate(parts):
        m = re.match(r"大于等于(\d+)(年|天)", label)
        day = int(m[1]) * (365 if m[2] == "年" else 1) if x else 0
        assert not tiers or day > tiers[-1][0]
        tiers.append([day, float(pct)])
    assert tiers and tiers[0][1] == 1.5 and tiers[-1][1] == 0
    assert all(0 <= v <= 100 for v in (management, custody, rate, standard, *(t[1] for t in tiers)))
    return dict(management=management, custody=custody, service=rate,
                firstYear=bool(step), standard=standard, cap=cap, redemption=tiers)


def reference(src, code, group, day, groups=GROUPS, checked=None):
    def document(extension, fallback):
        if checked:
            return plain((src / (code + extension)).read_text("utf-8-sig")).strip()
        return (src / (code + fallback)).read_text("utf-8-sig").strip()
    text = document(".checkfee", ".txt")
    name, rest = text.split("(" + code + ")基金费率", 1)
    assert 2 <= len(name) <= 64 and "<" not in name
    size = re.search(r"净资产规模： ([.0-9]+)亿元 （截止至：([0-9-]+)）", text)
    assert size and size[2] <= day
    page = document(".checknav", ".page")
    assert "("+code+")" in page[:100]
    unit = re.search(r"单位净值\s*\(\s*(\d{4}-\d\d-\d\d)\)\s*([\d.]+)", page)
    series, nav = nav_history((src / (code + ".nav")).read_text("utf8"), code, day)
    end = series[-1][0]
    assert unit and end.isoformat() == unit[1] and abs(nav - float(unit[2])) < .000051
    mark = re.search(r"跟踪标的：\s*([^|]+)\|\s*年化跟踪误差：\s*(--|[\d.]+%)", page)
    benchmark = groups[group][0]
    assert (mark[1].strip() if mark else None) == benchmark
    te = float(mark[2][:-1]) if mark and mark[2] != '--' else None
    assert te is None or 0 <= te <= 100
    periods = {}
    for years in (1, 3, 5):
        target = anniversary(end, years)
        start = max((t for t, x in series if t <= target), default=None)
        if not start or target - start > timedelta(days=7):
            continue
        result = window(series, start, end, set())
        if result:
            periods[years] = [start.isoformat(), result["total"], result["drawdown"]]
    audit = {}
    if checked:
        assert date.fromisoformat(day) <= date.fromisoformat(checked)
        other = json.loads((src / (code + ".sina_nav")).read_text("utf8"))
        assert max(other) == unit[1] and abs(other[unit[1]] - nav) < .000051
        audit["checked"] = checked
        channel = src / (code + ".salescheck")
        if channel.exists() and name.startswith("易方达"):
            audit["agency"] = distributor_sheet(channel.read_bytes())
        headline = re.search(r"购买手续费：\s*([\d.]+)%", page)
        if headline and abs(float(headline[1])-fees(text)["standard"]) > 0.0001:
            raise ValueError("inconsistent headline and fee table")
    return dict(name=name, group=group, day=unit[1], nav=nav, te=te, scale=float(size[1]), **audit,
                scaleDay=size[2], periods=periods, **fees(text))


def main(src, day, checked=None):
    out = {}
    for code, group in sorted(CODES.items()):
        try:
            out[code] = reference(src, code, group, day, checked=checked)
        except Exception as e:
            raise ValueError(f"Invalid public reference for {code}") from e
    data = ",\n".join(f'  "{code}":'+json.dumps(row, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
                       for code, row in out.items())
    Path("docs/js/fundTermsData.js").write_text(
        '// Generated by scripts/build_fund_terms.py from public share-class pages.\n'
        f'export const referenceDay="{day}";\nexport const references={{\n{data}\n}};\n', "utf8")
    print(len(out), "public share classes checked")


if __name__ == "__main__":
    main(Path(sys.argv[1]), *sys.argv[2:])
