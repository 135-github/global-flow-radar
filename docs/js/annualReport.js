/**
 * Global Flow Radar V18.0 — Print-Ready Private Quarterly/Annual Asset Health Report Generator
 * 100% browser-local, zero-CDN, zero-server HTML/PDF report builder:
 *  - Summarizes FIFO Ledger XIRR, total PnL, weighted modified duration & +50bp rate sensitivity
 *  - Renders Asset-Class & Currency X-Ray inline bars, IPS Guardrail compliance checklist,
 *    position-level FIFO ledger table, and sealed Decision Journal review log
 *  - Includes clean `@media print` styling & built-in 1-click Print / Save-as-PDF button
 */

import { escHtml, fmtNum, fmtSigned, isValidNum } from "./format.js";
import { todayIsoLocal } from "./wealthOs.js";

function fmtCny(v, dec = 0) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return n < 0 ? `-¥${abs}` : `¥${abs}`;
}

function fmtSignedCny(v, dec = 0) {
  if (!isValidNum(v)) return "—";
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (n > 0) return `+¥${abs}`;
  if (n < 0) return `-¥${abs}`;
  return "¥0";
}

function buildInlineBarRows(items) {
  if (!Array.isArray(items) || !items.length) {
    return `<tr><td colspan="4" class="muted">暂无持仓分布记录</td></tr>`;
  }
  return items
    .map((it) => {
      const pct = Math.max(0, Math.min(100, Number(it.weightPct) || 0));
      return `<tr>
        <td><span class="dot" style="background:${escHtml(it.color || "#5D9CEC")}"></span><strong>${escHtml(it.label || it.id)}</strong></td>
        <td class="num">${fmtCny(it.valueCny, 2)}</td>
        <td class="num"><strong>${pct.toFixed(1)}%</strong></td>
        <td><div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%;background:${escHtml(it.color || "#5D9CEC")}"></div></div></td>
      </tr>`;
    })
    .join("");
}

/**
 * Generate a self-contained, zero-CDN, print-ready HTML private wealth checkup report.
 */
export function generatePrivateAnnualReportHtml({
  ledger,
  ipsReport = null,
  journalEntries = [],
  latest = null,
  periodLabel = "",
  todayIso = todayIsoLocal(),
} = {}) {
  const s = ledger?.summary || {};
  const yearStr = String(todayIso || "").slice(0, 4) || "2026";
  const title = periodLabel || `${yearStr} 年度私人资产体检与纪律复盘报告`;
  const batchId = latest?.batch_id || "local";
  const xirrTxt = isValidNum(ledger?.xirrPct) ? fmtSigned(ledger.xirrPct, 2, "%") : "样本期不足";
  const durTxt = isValidNum(s.portfolioWeightedDuration) ? `${Number(s.portfolioWeightedDuration).toFixed(2)} 年` : "—";
  const shockTxt = isValidNum(s.rateShock50bpCny) ? `${fmtSignedCny(s.rateShock50bpCny)} (${fmtSigned(s.rateShock50bpPct, 2, "%")})` : "—";

  const posRows = (ledger?.positions || [])
    .map(
      (p) => `<tr>
        <td><strong>${escHtml(p.name)}</strong> <span class="code">${escHtml(p.assetKey)}</span></td>
        <td>${escHtml(p.currency || "CNY")}</td>
        <td class="num">${fmtNum(p.totalShares, 2)}</td>
        <td class="num">${fmtCny(p.costCny, 2)}</td>
        <td class="num"><strong>${fmtCny(p.marketValueCny, 2)}</strong></td>
        <td class="num ${p.unrealizedPnlCny >= 0 ? "pos" : "neg"}">${fmtSignedCny(p.unrealizedPnlCny, 2)}</td>
        <td class="num">${Number(p.weightPct || 0).toFixed(1)}%</td>
      </tr>`
    )
    .join("");

  const ipsRows = (ipsReport?.checks || [])
    .map(
      (c) => `<tr>
        <td><strong>${escHtml(c.label)}</strong></td>
        <td class="num">${escHtml(c.actualText || "—")}</td>
        <td class="num">${escHtml(c.ruleText || "—")}</td>
        <td><span class="pill ${c.passed ? "pill-ok" : "pill-warn"}">${c.passed ? "达标" : "超出护栏"}</span></td>
      </tr>`
    )
    .join("");

  const jrnRows = (Array.isArray(journalEntries) ? journalEntries.slice(0, 15) : [])
    .map(
      (j) => `<article class="jrn-item">
        <div class="jrn-head">
          <strong>${escHtml(j.title || "未命名记录")}</strong>
          <span class="muted">${escHtml(j.date || "")} · ${escHtml(j.tag || "")}${j.assetRef ? ` · ${escHtml(j.assetRef)}` : ""}</span>
        </div>
        <p>${escHtml(j.thesis || "")}</p>
        ${j.disciplineNote ? `<p class="muted">纪律核对：${escHtml(j.disciplineNote)}</p>` : ""}
        ${
          j.snapshot
            ? `<div class="snap-line">封印快照：批次 ${escHtml(j.snapshot.batch_id || "—")} · A股温度 ${j.snapshot.cn_temp ?? "—"} · 美股温度 ${j.snapshot.us_temp ?? "—"} · 中债10Y ${j.snapshot.cn_10y ?? "—"}% · 美债10Y ${j.snapshot.us_10y ?? "—"}%</div>`
            : ""
        }
      </article>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)} · Global Flow Radar V18.0.0</title>
  <style>
    :root { --bg:#F4F2EC; --card:#FFFFFF; --inset:#F8F6F1; --border:#E2DDD3; --border-strong:#C9C1B3; --ink:#141C26; --navy:#101722; --muted:#526072; --accent:#8F6B26; --brass:#CFAF70; --ok:#148361; --warn:#C03B4B; }
    * { box-sizing:border-box; }
    body { margin:0; padding:32px 20px 56px; background:var(--bg); color:var(--ink); font-family:"Inter","Segoe UI","PingFang SC","Microsoft YaHei UI",system-ui,sans-serif; font-variant-numeric:tabular-nums; line-height:1.58; -webkit-font-smoothing:antialiased; }
    .wrap { max-width:980px; margin:0 auto; display:flex; flex-direction:column; gap:18px; }
    .hero { background:var(--navy); color:#F4F2EC; border:1px solid #222E3F; border-top:3px solid var(--brass); border-radius:8px; padding:24px 28px; display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; box-shadow:0 8px 26px rgba(16,23,34,0.12); }
    .hero-eyebrow { font-size:10.5px; letter-spacing:0.14em; text-transform:uppercase; color:var(--brass); font-weight:600; margin-bottom:6px; }
    .hero h1 { margin:0 0 8px; font-size:21px; font-weight:680; letter-spacing:0.015em; color:#FFFFFF; }
    .hero .muted { color:#A7B4C6; font-size:12px; }
    .muted { color:var(--muted); font-size:12px; }
    .btn-print { background:var(--brass); color:#0E141D; border:none; border-radius:5px; padding:9px 16px; font-size:12.5px; font-weight:700; letter-spacing:0.02em; cursor:pointer; }
    .btn-print:hover { opacity:0.92; }
    .kpi-grid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:12px; }
    .kpi { background:var(--card); border:1px solid var(--border); border-top:2px solid var(--border-strong); border-radius:7px; padding:14px 16px; box-shadow:0 1px 3px rgba(20,28,38,0.04); }
    .kpi span { display:block; font-size:11px; color:var(--muted); letter-spacing:0.02em; }
    .kpi strong { display:block; font-size:19px; font-weight:700; letter-spacing:-0.015em; margin:5px 0 3px; color:var(--ink); }
    .card { background:var(--card); border:1px solid var(--border); border-radius:8px; padding:18px 22px; box-shadow:0 1px 3px rgba(20,28,38,0.04); }
    .card h2 { margin:0 0 12px; font-size:14.5px; font-weight:680; letter-spacing:0.02em; color:var(--ink); border-bottom:1px solid var(--border); padding-bottom:8px; display:flex; align-items:center; gap:8px; }
    .card h2::before { content:""; width:3px; height:14px; border-radius:2px; background:var(--accent); display:inline-block; }
    .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; }
    th, td { padding:8px 10px; border-bottom:1px solid var(--border); text-align:left; }
    th { font-size:11px; font-weight:600; letter-spacing:0.03em; color:var(--muted); background:var(--inset); border-bottom:1px solid var(--border-strong); }
    tbody tr:nth-child(even) td { background:rgba(248,246,241,0.55); }
    .num { text-align:right; }
    .code { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:11px; color:var(--muted); }
    .pos { color:var(--ok); font-weight:650; }
    .neg { color:var(--warn); font-weight:650; }
    .dot { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:6px; vertical-align:middle; }
    .bar-track { width:100%; height:7px; background:#EAE5DB; border-radius:999px; overflow:hidden; }
    .bar-fill { height:100%; border-radius:999px; }
    .pill { display:inline-block; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:600; }
    .pill-ok { background:rgba(20,131,97,0.11); color:var(--ok); border:1px solid rgba(20,131,97,0.25); }
    .pill-warn { background:rgba(192,59,75,0.10); color:var(--warn); border:1px solid rgba(192,59,75,0.25); }
    .jrn-item { padding:11px 0; border-bottom:1px dashed var(--border); }
    .jrn-item:last-child { border-bottom:none; }
    .jrn-head { display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:4px; }
    .jrn-item p { margin:3px 0; font-size:12.5px; }
    .snap-line { font-size:11px; color:var(--muted); background:var(--inset); border-left:2px solid var(--accent); padding:5px 9px; border-radius:0 4px 4px 0; margin-top:6px; }
    .foot { text-align:center; font-size:11px; color:var(--muted); padding:10px 12px 0; border-top:1px solid var(--border); letter-spacing:0.01em; }
    @media (max-width:768px) { .kpi-grid { grid-template-columns:repeat(2,1fr); } .grid-2 { grid-template-columns:1fr; } }
    @media print { body { background:#fff; padding:0; } .no-print { display:none !important; } .hero { -webkit-print-color-adjust:exact; print-color-adjust:exact; } .card, .hero, .kpi { break-inside:avoid; box-shadow:none; } }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div>
        <div class="hero-eyebrow">GLOBAL FLOW RADAR OS · PRIVATE WEALTH CHECKUP · LOCAL SOVEREIGN EDITION</div>
        <h1>${escHtml(title)}</h1>
        <div class="muted">生成日期：${escHtml(todayIso)} · 纯本机浏览器离线生成（个人财务数据零离机）· 行情参考批次 ${escHtml(batchId)}</div>
      </div>
      <button class="btn-print no-print" onclick="window.print()">打印 / 另存为 PDF</button>
    </header>

    <section class="kpi-grid">
      <div class="kpi">
        <span>组合总市值 (折合 CNY)</span>
        <strong>${fmtCny(s.totalMarketValueCny, 2)}</strong>
        <span>在途批次 ${s.openLotCount || 0} 笔 · 持有 ${s.positionCount || 0} 标的</span>
      </div>
      <div class="kpi">
        <span>资金加权年化 (XIRR)</span>
        <strong class="${(ledger?.xirrPct || 0) >= 0 ? "pos" : "neg"}">${escHtml(xirrTxt)}</strong>
        <span>总盈亏 ${fmtSignedCny(s.totalPnlCny, 0)}（含分红 ${fmtCny(s.realizedDividendCny, 0)}）</span>
      </div>
      <div class="kpi">
        <span>组合加权修正久期</span>
        <strong>${escHtml(durTxt)}</strong>
        <span>利率 +50bp 冲击：${escHtml(shockTxt)}</span>
      </div>
      <div class="kpi">
        <span>未满 7 天高费风险敞口</span>
        <strong class="${(s.penaltyValueCny || 0) > 0 ? "neg" : "pos"}">${fmtCny(s.penaltyValueCny || 0, 0)}</strong>
        <span>累计已付交易费 ${fmtCny(s.totalFeesPaidCny || 0, 2)}</span>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>资产大类穿透 X-Ray</h2>
        <table>
          <thead><tr><th>大类</th><th class="num">市值 (CNY)</th><th class="num">占比</th><th style="width:32%">分布</th></tr></thead>
          <tbody>${buildInlineBarRows(ledger?.categoryXray)}</tbody>
        </table>
      </div>
      <div class="card">
        <h2>真实币种敞口穿透 (CNY / USD / HKD)</h2>
        <table>
          <thead><tr><th>币种</th><th class="num">市值 (CNY)</th><th class="num">占比</th><th style="width:32%">分布</th></tr></thead>
          <tbody>${buildInlineBarRows(ledger?.currencyXray)}</tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>个人投资宪章 (IPS) 护栏合规体检</h2>
      <table>
        <thead><tr><th>风控护栏项</th><th class="num">当前实际值</th><th class="num">自设纪律线</th><th>核验状态</th></tr></thead>
        <tbody>${ipsRows || '<tr><td colspan="4" class="muted">暂无 IPS 护栏核验记录</td></tr>'}</tbody>
      </table>
    </section>

    <section class="card">
      <h2>持仓汇总明细 (FIFO 账本口径)</h2>
      <table>
        <thead><tr><th>标的 / 代码</th><th>币种</th><th class="num">持仓份额</th><th class="num">持仓成本</th><th class="num">实时市值</th><th class="num">浮动盈亏</th><th class="num">权重</th></tr></thead>
        <tbody>${posRows || '<tr><td colspan="7" class="muted">当前 FIFO 账本为空</td></tr>'}</tbody>
      </table>
    </section>

    <section class="card">
      <h2>市场快照封印决策复盘档案（最近 ${Math.min(15, journalEntries.length)} 条）</h2>
      ${jrnRows || '<p class="muted">暂无决策复盘日记记录。</p>'}
    </section>

    <footer class="foot">
      免责声明：本私人资产体检报告由 Global Flow Radar V18.0.0 在本机浏览器离线生成，所有数据仅来源于您本人录入的本地账本与公开行情快照，仅供个人财务归档与纪律复盘，不构成任何投资或税务建议。
    </footer>
  </div>
</body>
</html>`;
}
