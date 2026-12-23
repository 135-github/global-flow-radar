#!/usr/bin/env python3
"""
Global Flow Radar V13.0.0 — Automated Weekly IC Investment Committee Brief Generator

Builds a self-contained, zero-CDN, zero-emoji, print/PDF-friendly static HTML weekly archive
under docs/briefs/YYYY-Www.html plus a machine-readable index at docs/briefs/index.json.
Strictly factual metrics sourced from sealed latest/macro/positioning/sentinel snapshots.
Zero investment advice; zero fabricated figures.
"""

from __future__ import annotations

import argparse
import html
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BJT = timezone(timedelta(hours=8))
ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "docs" / "data"
BRIEFS_DIR = ROOT_DIR / "docs" / "briefs"


def _esc(val: Any) -> str:
    return html.escape(str(val if val is not None else "—"), quote=True)


def _num(val: Any) -> Optional[float]:
    if val is None or val == "" or isinstance(val, bool):
        return None
    try:
        n = float(val)
        return n if n == n and abs(n) != float("inf") else None
    except (TypeError, ValueError):
        return None


def _fmt_signed(val: Any, dec: int = 2, suffix: str = "") -> str:
    n = _num(val)
    if n is None:
        return "—"
    sign = "+" if n > 0 else ""
    return f"{sign}{n:.{dec}f}{suffix}"


def _fmt_num(val: Any, dec: int = 2, suffix: str = "") -> str:
    n = _num(val)
    if n is None:
        return "—"
    return f"{n:.{dec}f}{suffix}"


def _cls(val: Any) -> str:
    n = _num(val)
    if n is None or abs(n) < 1e-12:
        return "val-flat"
    return "val-up" if n > 0 else "val-down"


def compute_iso_week_id(date_str: Optional[str] = None) -> str:
    if date_str:
        try:
            dt = datetime.strptime(date_str[:10], "%Y-%m-%d")
            y, w, _ = dt.isocalendar()
            return f"{y}-W{w:02d}"
        except ValueError:
            pass
    dt = datetime.now(BJT)
    y, w, _ = dt.isocalendar()
    return f"{y}-W{w:02d}"


def build_weekly_brief_html(
    week_id: str,
    latest: Dict[str, Any],
    macro: Optional[Dict[str, Any]] = None,
    positioning: Optional[Dict[str, Any]] = None,
    sentinel: Optional[Dict[str, Any]] = None,
    generated_at: Optional[str] = None,
) -> Tuple[str, Dict[str, Any]]:
    """Render a standalone zero-CDN HTML Weekly IC Brief and its archive metadata record."""
    gen_iso = generated_at or datetime.now(BJT).strftime("%Y-%m-%dT%H:%M:%S+08:00")
    meta = (latest or {}).get("meta") or {}
    trade_date = meta.get("trade_date") or gen_iso[:10]
    batch_id = (latest or {}).get("batch_id") or "—"
    market_dates = meta.get("market_dates") or {}

    temps = (latest or {}).get("temperatures") or {}
    bonds = (latest or {}).get("bonds") or {}
    spreads = bonds.get("spreads") or {}
    etfs = list((latest or {}).get("cn_etfs") or [])
    globals_list = list((latest or {}).get("global_markets") or [])
    sb = (latest or {}).get("southbound") or {}
    daily_facts = list((latest or {}).get("daily_facts") or [])

    # 1. Cross-market scorecard (5D & 1D & 52W drawdown from latest.dashboard.returns if present)
    ret_map = (((latest or {}).get("dashboard") or {}).get("returns") or {})
    core_ids = ["510300", "512890", "HSI", "3033", "SPY", "QQQ", "GLD", "TLT", "511010", "511090", "DXY", "USDCNY"]
    catalog = {x.get("id"): x for x in globals_list}
    for e in etfs:
        if e.get("id") not in catalog:
            catalog[e.get("id")] = e

    score_rows_html: List[str] = []
    for sid in core_ids:
        it = catalog.get(sid)
        if not it:
            continue
        r5 = (ret_map.get(sid) or {}).get("5")
        r20 = (ret_map.get(sid) or {}).get("20")
        px = _num(it.get("price"))
        dec = 3 if (px is not None and px < 20) else 2
        score_rows_html.append(
            f"<tr>"
            f"<td><strong>{_esc(it.get('name'))}</strong> <span class='code'>{_esc(sid)}</span></td>"
            f"<td>{_esc(it.get('as_of') or '—')}</td>"
            f"<td class='num'>{_fmt_num(px, dec)}</td>"
            f"<td class='num {_cls(it.get('change_pct'))}'>{_fmt_signed(it.get('change_pct'), 2, '%')}</td>"
            f"<td class='num {_cls(r5)}'>{_fmt_signed(r5, 2, '%')}</td>"
            f"<td class='num {_cls(r20)}'>{_fmt_signed(r20, 2, '%')}</td>"
            f"<td class='num'>{_fmt_signed(it.get('drawdown_52w_pct'), 2, '%')}</td>"
            f"</tr>"
        )

    # 2. Temperature strip
    temp_cards_html: List[str] = []
    for key, label in [("CN", "A股核心 (510300)"), ("US", "美股大盘 (SPY)"), ("HK", "港股大盘 (HSI)")]:
        t = temps.get(key) or {}
        score = _num(t.get("score"))
        temp_cards_html.append(
            f"<div class='kpi'>"
            f"<div class='kpi-label'>{_esc(label)} 5因子温度</div>"
            f"<div class='kpi-val'>{_fmt_num(score, 1)} <span class='muted'>/ 100</span></div>"
            f"<div class='kpi-sub'>{_esc(t.get('zone_label') or '—')} · 截至 {_esc(t.get('as_of') or '—')}</div>"
            f"</div>"
        )

    # 3. ETF 5D flow leaders & laggards
    etfs_with_5d = [e for e in etfs if _num(e.get("flow_5d_yi")) is not None]
    top_in = sorted(etfs_with_5d, key=lambda x: float(x["flow_5d_yi"]), reverse=True)[:5]
    top_out = sorted(etfs_with_5d, key=lambda x: float(x["flow_5d_yi"]))[:5]
    broad_etfs = [e for e in etfs if e.get("is_broad")]
    broad_5d = (
        round(sum(float(e["flow_5d_yi"]) for e in broad_etfs), 2)
        if len(broad_etfs) == 8 and all(_num(e.get("flow_5d_yi")) is not None for e in broad_etfs)
        else None
    )

    def _etf_rows(items: List[Dict[str, Any]]) -> str:
        if not items:
            return "<tr><td colspan='5' class='muted'>暂无完整 5 日连续份额记录</td></tr>"
        out = []
        for e in items:
            out.append(
                f"<tr>"
                f"<td><strong>{_esc(e.get('name'))}</strong> <span class='code'>{_esc(e.get('code'))}</span></td>"
                f"<td>{_esc(e.get('category'))}</td>"
                f"<td class='num {_cls(e.get('net_flow_yi'))}'>{_fmt_signed(e.get('net_flow_yi'), 2, '亿')}</td>"
                f"<td class='num {_cls(e.get('flow_5d_yi'))}'>{_fmt_signed(e.get('flow_5d_yi'), 2, '亿')}</td>"
                f"<td class='num {_cls(e.get('flow_20d_yi'))}'>{_fmt_signed(e.get('flow_20d_yi'), 2, '亿')}</td>"
                f"</tr>"
            )
        return "".join(out)

    # 4. Macro Liquidity & CFTC COT summary
    macro_series = (macro or {}).get("series") or {}
    us_liq = (macro_series.get("us_net_liquidity") or {}).get("latest") or {}
    us_real = (macro_series.get("us_real_yields") or {}).get("latest") or {}
    cn_m = (macro_series.get("cn_money_supply") or {}).get("latest") or {}
    cn_res = (macro_series.get("cn_reserves") or {}).get("latest") or {}
    cot_contracts = ((positioning or {}).get("cot") or {}).get("contracts") or []

    cot_rows_html = []
    for c in cot_contracts:
        lt = c.get("latest") or {}
        pct = _num(lt.get("percentile_3y") if "percentile_3y" in lt else c.get("pct_3y"))
        net_val = lt.get("primary_net") if "primary_net" in lt else c.get("net")
        wow_val = lt.get("chg_1w") if "chg_1w" in lt else c.get("wow_net")
        oi_pct = lt.get("net_oi_pct") if "net_oi_pct" in lt else c.get("net_pct_oi")
        flag = lt.get("zone_label") or ("3年极高分位" if (pct is not None and pct >= 85) else ("3年极低分位" if (pct is not None and pct <= 15) else "中性区间"))
        cot_rows_html.append(
            f"<tr>"
            f"<td><strong>{_esc(c.get('name'))}</strong> <span class='code'>{_esc(c.get('id'))}</span></td>"
            f"<td>{_esc(lt.get('date') or c.get('as_of') or '—')}</td>"
            f"<td class='num {_cls(net_val)}'>{_fmt_signed(net_val, 0)}</td>"
            f"<td class='num {_cls(wow_val)}'>{_fmt_signed(wow_val, 0)}</td>"
            f"<td class='num'>{_fmt_num(oi_pct, 1, '%')}</td>"
            f"<td class='num'><strong>{_fmt_num(pct, 1, '%')}</strong> ({_esc(flag)})</td>"
            f"</tr>"
        )

    # 5. Rates table
    cn_curve = {x.get("tenor"): x for x in (bonds.get("cn_curve") or [])}
    us_curve = {x.get("tenor"): x for x in (bonds.get("us_curve") or [])}
    rate_rows_html = []
    for tenor in ["1Y", "3Y", "5Y", "10Y", "30Y"]:
        cn_r = cn_curve.get(tenor) or {}
        us_r = us_curve.get(tenor) or {}
        rate_rows_html.append(
            f"<tr>"
            f"<td><strong>{_esc(tenor)}</strong></td>"
            f"<td class='num'>{_fmt_num(cn_r.get('yield'), 3, '%')}</td>"
            f"<td class='num {_cls(cn_r.get('change_bp'))}'>{_fmt_signed(cn_r.get('change_bp'), 1, ' bp')}</td>"
            f"<td class='num'>{_fmt_num(us_r.get('yield'), 3, '%')}</td>"
            f"<td class='num {_cls(us_r.get('change_bp'))}'>{_fmt_signed(us_r.get('change_bp'), 1, ' bp')}</td>"
            f"</tr>"
        )

    # 6. Sentinel section
    sent_results = (sentinel or {}).get("results") or []
    sent_rows_html = []
    for r in sent_results:
        st_label = "已触发" if r.get("triggered") else ("数据缺失" if r.get("status") == "nodata" else "常规区间")
        st_cls = "tag-warn" if r.get("triggered") else "tag-ok"
        sent_rows_html.append(
            f"<tr>"
            f"<td><span class='tag {st_cls}'>{st_label}</span></td>"
            f"<td><strong>{_esc(r.get('name'))}</strong></td>"
            f"<td class='num'>{_esc(r.get('actual_text'))}</td>"
            f"<td class='num'>{_esc(r.get('threshold_text') or '—')}</td>"
            f"<td>{_esc(r.get('as_of') or '—')}</td>"
            f"</tr>"
        )

    facts_html = "".join(f"<li>{_esc(f)}</li>" for f in daily_facts) or "<li>暂无核心事实摘要</li>"
    cn10_y = _num((cn_curve.get("10Y") or {}).get("yield"))
    us10_y = _num((us_curve.get("10Y") or {}).get("yield"))
    triggered_n = ((sentinel or {}).get("summary") or {}).get("triggered_count", 0)

    title = f"全球资金周报 · {week_id}（截至 {trade_date}）"
    doc_html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{_esc(title)} · Global Flow Radar V13.0.0</title>
  <style>
    :root {{
      --bg:#0b1018; --panel:#121b27; --panel-alt:#1a2636; --border:#253344;
      --text:#eef3fa; --muted:#9fb0c5; --accent:#f6c666; --up:#ff7883; --down:#36d6a2;
    }}
    * {{ box-sizing:border-box; }}
    body {{
      margin:0; padding:24px 16px 48px; background:var(--bg); color:var(--text);
      font-family:Inter,"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;
      font-variant-numeric:tabular-nums; line-height:1.55;
    }}
    .wrap {{ max-width:1040px; margin:0 auto; display:flex; flex-direction:column; gap:16px; }}
    .hero {{
      background:linear-gradient(115deg, rgba(246,198,102,0.12), transparent 48%), var(--panel);
      border:1px solid var(--border); border-radius:12px; padding:20px 22px;
      display:flex; justify-content:space-between; align-items:flex-start; gap:14px; flex-wrap:wrap;
    }}
    .hero h1 {{ margin:4px 0 6px; font-size:22px; }}
    .super {{ color:var(--accent); font-size:11.5px; font-weight:700; letter-spacing:.08em; }}
    .meta {{ font-size:12px; color:var(--muted); }}
    .actions {{ display:flex; gap:8px; flex-wrap:wrap; }}
    .btn {{
      display:inline-flex; align-items:center; padding:6px 12px; border-radius:6px;
      background:var(--panel-alt); border:1px solid var(--border); color:var(--text);
      text-decoration:none; font-size:12px; cursor:pointer; font-family:inherit;
    }}
    .btn:hover {{ border-color:var(--accent); color:var(--accent); }}
    .card {{ background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:16px 18px; }}
    .card h2 {{ margin:0 0 10px; font-size:16px; border-left:3px solid var(--accent); padding-left:9px; }}
    .kpi-grid {{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }}
    .kpi-grid-4 {{ grid-template-columns:repeat(4,minmax(0,1fr)); }}
    .kpi {{ background:var(--panel-alt); border:1px solid var(--border); border-radius:8px; padding:11px 13px; }}
    .kpi-label {{ font-size:11.5px; color:var(--muted); }}
    .kpi-val {{ font-size:19px; font-weight:700; margin:3px 0; }}
    .kpi-sub {{ font-size:11.5px; color:var(--muted); }}
    .grid-2 {{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }}
    .table-wrap {{ overflow-x:auto; }}
    table {{ width:100%; border-collapse:collapse; font-size:12.5px; }}
    th, td {{ padding:8px 9px; border-bottom:1px solid var(--border); text-align:left; }}
    th {{ color:var(--muted); font-weight:600; font-size:11.5px; }}
    .num {{ text-align:right; white-space:nowrap; }}
    .code {{ font-size:11px; color:var(--muted); margin-left:4px; }}
    .muted {{ color:var(--muted); }}
    .val-up {{ color:var(--up); font-weight:600; }}
    .val-down {{ color:var(--down); font-weight:600; }}
    .val-flat {{ color:var(--muted); }}
    .facts {{ margin:0; padding-left:18px; font-size:13px; }}
    .facts li {{ margin-bottom:5px; }}
    .tag {{ display:inline-block; padding:2px 7px; border-radius:999px; font-size:11px; font-weight:600; }}
    .tag-warn {{ background:rgba(246,198,102,0.16); color:var(--accent); border:1px solid rgba(246,198,102,0.45); }}
    .tag-ok {{ background:rgba(54,214,162,0.12); color:var(--down); border:1px solid rgba(54,214,162,0.35); }}
    .foot {{ font-size:11.5px; color:var(--muted); text-align:center; padding-top:8px; }}
    @media (max-width:820px) {{
      .kpi-grid, .kpi-grid-4, .grid-2 {{ grid-template-columns:1fr; }}
    }}
    @media print {{
      body {{ background:#fff; color:#111; padding:0; }}
      .card, .hero, .kpi {{ background:#fff; border-color:#ccc; }}
      .actions {{ display:none; }}
      .muted, .meta, th, .kpi-label, .kpi-sub {{ color:#444; }}
    }}
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div>
        <div class="super">GLOBAL FLOW RADAR · WEEKLY IC BRIEF ARCHIVE</div>
        <h1>{_esc(title)}</h1>
        <div class="meta">数据批次：<code>{_esc(batch_id)}</code> · A股 {_esc(market_dates.get('CN') or '—')} · 港股 {_esc(market_dates.get('HK') or '—')} · 美股 {_esc(market_dates.get('US') or '—')} · 生成时间 {_esc(gen_iso)}</div>
      </div>
      <div class="actions">
        <button class="btn" type="button" onclick="window.print()">打印 / 存为 PDF</button>
        <a class="btn" href="../index.html#/tab/sentinel">返回主动哨兵与档案库</a>
        <a class="btn" href="../index.html#/tab/overview">返回主终端</a>
      </div>
    </header>

    <section class="card">
      <h2>一、执行摘要与市场位置温度</h2>
      <div class="kpi-grid" style="margin-bottom:12px">{''.join(temp_cards_html)}</div>
      <ul class="facts">{facts_html}</ul>
    </section>

    <section class="card">
      <h2>二、全球宏观流动性水龙头与利率定价锚</h2>
      <div class="kpi-grid kpi-grid-4" style="margin-bottom:12px">
        <div class="kpi">
          <div class="kpi-label">美元净流动性 (SOMA−TGA−RRP)</div>
          <div class="kpi-val">${_fmt_num(us_liq.get('net_liq_t'), 3)}T</div>
          <div class="kpi-sub">4周变动 {_fmt_signed(us_liq.get('delta_4w_b'), 1, 'B')} · 截至 {_esc(us_liq.get('date') or '—')}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">美国 10Y 实际利率 (TIPS)</div>
          <div class="kpi-val">{_fmt_num(us_real.get('real_10y'), 2, '%')}</div>
          <div class="kpi-sub">10Y通胀预期 {_fmt_num(us_real.get('breakeven_10y'), 2, '%')} · 截至 {_esc(us_real.get('date') or '—')}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">中美 10Y 国债利差</div>
          <div class="kpi-val">{_fmt_signed(spreads.get('us_cn_10y_bp'), 0, ' bp')}</div>
          <div class="kpi-sub">中债 {_fmt_num(cn10_y, 3, '%')} / 美债 {_fmt_num(us10_y, 3, '%')}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">中国 M1−M2 剪刀差 / 黄金外储</div>
          <div class="kpi-val">{_fmt_signed(cn_m.get('m1_m2_gap'), 2, ' pp')}</div>
          <div class="kpi-sub">官方黄金占外储 {_fmt_num(cn_res.get('gold_share_pct'), 2, '%')} · 截至 {_esc(cn_m.get('date') or '—')}</div>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>期限节点</th><th class="num">中债收益率</th><th class="num">中债日变动</th><th class="num">美债收益率</th><th class="num">美债日变动</th></tr></thead>
          <tbody>{''.join(rate_rows_html)}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>三、跨市场核心资产表现矩阵</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>标的</th><th>收盘日</th><th class="num">收盘价</th><th class="num">1日涨跌</th><th class="num">5日涨跌</th><th class="num">20日涨跌</th><th class="num">52周回撤</th></tr></thead>
          <tbody>{''.join(score_rows_html)}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>四、A股 ETF 5日申赎榜单与港股通南向资金</h2>
      <p class="meta" style="margin:0 0 10px">A股 8只宽基 5日累计净申赎：<strong>{_fmt_signed(broad_5d, 2, ' 亿元')}</strong> · 港股通南向 5日累计净买额：<strong>{_fmt_signed(sb.get('sum_5d_yi_hkd'), 2, ' 亿港元')}</strong>（截至 {_esc(sb.get('as_of') or '—')}）</p>
      <div class="grid-2">
        <div class="table-wrap">
          <div class="meta" style="margin-bottom:6px"><strong>5日净申购居前 (TOP 5)</strong></div>
          <table>
            <thead><tr><th>ETF</th><th>分类</th><th class="num">1日</th><th class="num">5日</th><th class="num">20日</th></tr></thead>
            <tbody>{_etf_rows(top_in)}</tbody>
          </table>
        </div>
        <div class="table-wrap">
          <div class="meta" style="margin-bottom:6px"><strong>5日净赎回居前 (TOP 5)</strong></div>
          <table>
            <thead><tr><th>ETF</th><th>分类</th><th class="num">1日</th><th class="num">5日</th><th class="num">20日</th></tr></thead>
            <tbody>{_etf_rows(top_out)}</tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>五、CFTC 官方期货机构持仓 (COT) 周度快照</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>期货合约</th><th>报告日</th><th class="num">机构净持仓</th><th class="num">周变动</th><th class="num">占总持仓</th><th class="num">3年分位</th></tr></thead>
          <tbody>{''.join(cot_rows_html) if cot_rows_html else '<tr><td colspan="6" class="muted">暂无 CFTC 持仓快照</td></tr>'}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>六、主动哨兵规则触发日志（本次触发 {triggered_n} 条）</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>状态</th><th>观察规则</th><th class="num">当前读数</th><th class="num">触发阈值</th><th>数据日期</th></tr></thead>
          <tbody>{''.join(sent_rows_html) if sent_rows_html else '<tr><td colspan="5" class="muted">暂无哨兵规则日志</td></tr>'}</tbody>
        </table>
      </div>
    </section>

    <footer class="foot">
      免责声明：本周报由 Global Flow Radar V13.0.0 自动归档，所有数据来源于官方及公开接口，仅供个人学习与客观复盘，不构成任何证券投资建议。
    </footer>
  </div>
</body>
</html>
"""

    record = {
        "week_id": week_id,
        "title": title,
        "as_of": trade_date,
        "generated_at": gen_iso,
        "batch_id": batch_id,
        "path": f"./briefs/{week_id}.html",
        "highlights": {
            "cn_temp": _num((temps.get("CN") or {}).get("score")),
            "us_temp": _num((temps.get("US") or {}).get("score")),
            "cn_10y": cn10_y,
            "us_10y": us10_y,
            "broad_5d_yi": broad_5d,
            "us_net_liq_t": _num(us_liq.get("net_liq_t")),
            "triggered_count": triggered_n,
        },
    }
    return doc_html, record


def _load_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def generate_weekly_archive(week_id: Optional[str] = None) -> Dict[str, Any]:
    latest = _load_json(DATA_DIR / "latest.json") or {}
    macro = _load_json(DATA_DIR / "macro.json")
    positioning = _load_json(DATA_DIR / "positioning.json")
    sentinel = _load_json(DATA_DIR / "sentinel.json")

    trade_date = ((latest.get("meta") or {}).get("trade_date")) or None
    wid = week_id or compute_iso_week_id(trade_date)
    html_text, record = build_weekly_brief_html(wid, latest, macro, positioning, sentinel)

    BRIEFS_DIR.mkdir(parents=True, exist_ok=True)
    out_file = BRIEFS_DIR / f"{wid}.html"
    out_file.write_text(html_text, encoding="utf-8")

    index_path = BRIEFS_DIR / "index.json"
    existing = _load_json(index_path)
    items: List[Dict[str, Any]] = list((existing or {}).get("items") or [])
    items = [x for x in items if x.get("week_id") != wid]
    items.append(record)
    items.sort(key=lambda x: str(x.get("week_id") or ""), reverse=True)
    index_doc = {
        "schema_version": 1,
        "updated_at": record["generated_at"],
        "count": len(items),
        "items": items[:104],  # keep up to 2 years of weekly archives in index
    }
    index_path.write_text(json.dumps(index_doc, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[brief] wrote {out_file.relative_to(ROOT_DIR)} ({len(html_text)} bytes) | archive count={index_doc['count']}")
    return record


def main() -> None:
    parser = argparse.ArgumentParser(description="Global Flow Radar V13.0.0 Weekly IC Brief Generator")
    parser.add_argument("--week", default=None, help="Explicit ISO week id, e.g. 2026-W52")
    args = parser.parse_args()
    generate_weekly_archive(week_id=args.week)


if __name__ == "__main__":
    main()
