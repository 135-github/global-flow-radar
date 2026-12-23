/**
 * Global Flow Radar V17.0 — Sovereign Ledger Storage, Zero-Upload Statement Adapter & Lifecycle SWR Sandbox View
 * Lazy-loaded inside #/tab/calc (zero first-paint JS bloat).
 */

import { escHtml, fmtSigned, getCssVar } from "../format.js";
import { CATEGORY_MAP, STORAGE_KEYS, computeFifoLedger, loadLocalJson, saveLocalJson, todayIsoLocal } from "../wealthOs.js";
import { getSovereignStorageStats, mirrorLocalToIdb } from "../storage/idb.js";
import {
  SAMPLE_BROKER_STATEMENT,
  dedupeParsedTransactions,
  parseBrokerStatement,
} from "../statementParser.js";
import {
  LIFE_PLAN_STORAGE_KEY,
  LIFE_PORTFOLIO_PROFILES,
  normalizeLifePlan,
} from "../lifePlanner.js";
import { executeQuantJob } from "../workers/quant.worker.js";

function cssColor(name, fb) {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return fb;
  return getCssVar(name) || fb;
}

function fmtWan(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 10000) return `¥${(n / 10000).toFixed(1)}万`;
  return `¥${Math.round(n).toLocaleString("zh-CN")}`;
}

/**
 * Pure SVG Fan Chart for Real Purchasing-Power Wealth Trajectories (P10-P90) + Retirement & Life Events.
 */
export function buildLifeFanSvg(res) {
  if (!res || !res.ages?.length || res.ages.length < 2) {
    return `<div class="chart-empty">暂无人生现金流模拟路径</div>`;
  }
  const { ages, bands, plan } = res;
  const n = ages.length;
  const W = 700;
  const H = 265;
  const pad = { top: 28, right: 24, bottom: 30, left: 66 };
  const cw = W - pad.left - pad.right;
  const ch = H - pad.top - pad.bottom;

  const maxV = Math.max(100000, ...bands.p90) * 1.06;
  const xAt = (i) => pad.left + (i / (n - 1)) * cw;
  const yOf = (v) => pad.top + ch - (Math.max(0, v) / maxV) * ch;

  const cAccent = cssColor("--accent", "#CFAF70");
  const cBlue = cssColor("--s-2", "#5D9CEC");
  const cGreen = cssColor("--st-ok", "#24B38A");
  const cRed = cssColor("--st-err", "#E05A6A");
  const cGrid = cssColor("--grid", "rgba(150,164,184,0.12)");
  const cTxt = cssColor("--text-sec", "#96A4B8");

  const areaPoly = (upper, lower) => {
    const fwd = upper.map((v, i) => `${xAt(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    const rev = [...lower].reverse().map((v, i) => `${xAt(n - 1 - i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    return `${fwd} ${rev}`;
  };
  const linePath = (arr) => arr.map((v, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");

  const yTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const val = maxV * f;
      const y = yOf(val).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="${cGrid}" />
              <text x="${pad.left - 7}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" fill="${cTxt}" font-size="9.5">${escHtml(fmtWan(val))}</text>`;
    })
    .join("");

  const xStep = Math.max(1, Math.floor((n - 1) / 6));
  const xTickIndices = [];
  for (let i = 0; i < n; i += xStep) xTickIndices.push(i);
  const lastTick = xTickIndices[xTickIndices.length - 1];
  if (lastTick !== n - 1) {
    if ((n - 1) - lastTick < Math.max(3, Math.ceil(xStep * 0.55))) {
      xTickIndices[xTickIndices.length - 1] = n - 1;
    } else {
      xTickIndices.push(n - 1);
    }
  }
  const xTicks = xTickIndices.map(
    (idx) => `<text x="${xAt(idx).toFixed(1)}" y="${H - 9}" text-anchor="middle" fill="${cTxt}" font-size="9.5">${ages[idx]}岁</text>`
  );

  // Retirement vertical line
  const retIdx = Math.max(0, Math.min(n - 1, plan.retireAge - plan.currentAge));
  const retX = xAt(retIdx).toFixed(1);
  const retLine = `<line x1="${retX}" y1="${pad.top}" x2="${retX}" y2="${pad.top + ch}" stroke="${cAccent}" stroke-width="1.4" stroke-dasharray="4,3" />
    <text x="${Number(retX) + 4}" y="${pad.top + 12}" fill="${cAccent}" font-size="9.5" font-weight="700">退休提领起点 (${plan.retireAge}岁)</text>`;

  // Major life events pins on P50 curve
  const evPins = (plan.events || [])
    .map((ev) => {
      const idx = ev.age - plan.currentAge;
      if (idx < 0 || idx >= n) return "";
      const x = xAt(idx).toFixed(1);
      const y = yOf(bands.p50[idx]).toFixed(1);
      const col = ev.amountCny < 0 ? cRed : cGreen;
      return `<g><title>${ev.age}岁 ${escHtml(ev.label)} (${fmtWan(ev.amountCny)})</title>
        <circle cx="${x}" cy="${y}" r="4" fill="${col}" stroke="var(--panel)" stroke-width="1.2" />
      </g>`;
    })
    .join("");

  return `<svg class="v17-life-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="人生现金流实际购买力 P10-P90 扇形分布图">
    <text x="${pad.left}" y="15" fill="${cTxt}" font-size="10.5">实际购买力净值分布（已扣除 ${plan.inflationPct}% 年通胀 · ${plan.simulations} 条肥尾蒙特卡洛路径）：<tspan fill="${cBlue}">浅带 P10-P90</tspan> · <tspan fill="${cAccent}" font-weight="700">金线 P50 中位数</tspan> · <tspan fill="${cRed}">红线 P10 压力路径</tspan></text>
    ${yTicks}
    <polygon points="${areaPoly(bands.p90, bands.p10)}" fill="${cBlue}" opacity="0.14" />
    <polygon points="${areaPoly(bands.p75, bands.p25)}" fill="${cBlue}" opacity="0.22" />
    <path d="${linePath(bands.p10)}" fill="none" stroke="${cRed}" stroke-width="1.5" stroke-dasharray="3,2" />
    <path d="${linePath(bands.p50)}" fill="none" stroke="${cAccent}" stroke-width="2.2" />
    <path d="${linePath(bands.p90)}" fill="none" stroke="${cGreen}" stroke-width="1.3" opacity="0.8" />
    ${retLine}
    ${evPins}
    ${xTicks.join("")}
  </svg>`;
}

/**
 * Pure SVG horizontal bar chart for Safe Withdrawal Rate (SWR) Survival Rates across 2.5% - 5.0%.
 */
export function buildSwrBarSvg(res) {
  const list = res?.swrMatrix || [];
  if (!list.length) return `<div class="chart-empty">暂无提领率存活表</div>`;

  const W = 440;
  const rowH = 34;
  const padL = 62;
  const padR = 132;
  const padT = 28;
  const H = padT + list.length * rowH + 10;
  const plotW = W - padL - padR;

  const cOk = cssColor("--st-ok", "#24B38A");
  const cWarn = cssColor("--st-warn", "#D4A959");
  const cErr = cssColor("--st-err", "#E05A6A");
  const cTxt = cssColor("--text", "#EDF1F7");
  const cMuted = cssColor("--text-sec", "#96A4B8");

  const rows = list
    .map((r, i) => {
      const y = padT + i * rowH;
      const bw = Math.max(2, (r.survivalPct / 100) * plotW);
      const col = r.survivalPct >= 90 ? cOk : r.survivalPct >= 75 ? cWarn : cErr;
      return `<g>
        <text x="${padL - 8}" y="${y + 18}" text-anchor="end" fill="${cTxt}" font-size="11.5" font-weight="700">${r.ratePct.toFixed(1)}%</text>
        <rect x="${padL}" y="${y + 5}" width="${plotW}" height="18" rx="4" fill="var(--border)" opacity="0.28" />
        <rect x="${padL}" y="${y + 5}" width="${bw.toFixed(1)}" height="18" rx="4" fill="${col}" opacity="0.88">
          <title>初始年提领率 ${r.ratePct.toFixed(1)}% · ${r.years}年不断流存活率 ${r.survivalPct}% · 需退休资产 ${fmtWan(r.requiredFireCny)}</title>
        </rect>
        <text x="${W - padR + 8}" y="${y + 18}" fill="${col}" font-size="10.8" font-weight="700">${r.survivalPct.toFixed(1)}% <tspan fill="${cMuted}" font-weight="400">· 需${escHtml(fmtWan(r.requiredFireCny))}</tspan></text>
      </g>`;
    })
    .join("");

  return `<svg class="v17-swr-svg simple-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="不同初始安全提领率 SWR 历史不断流存活率">
    <text x="${padL}" y="15" fill="${cMuted}" font-size="10.5">不同初始提领率 · 退休 ${list[0].years} 年通胀调整后不断流存活率</text>
    ${rows}
  </svg>`;
}

/**
 * Pure HTML preview table for zero-upload local broker/fund statement parser.
 */
export function buildStatementPreviewHtml(parsed, deduped) {
  if (!parsed) return "";
  if (!parsed.transactions.length) {
    return `<div class="v9-alert-banner v9-alert-warn">${escHtml(parsed.errors?.[0] || "未解析到有效流水记录")}</div>`;
  }
  const rows = deduped.unique
    .slice(0, 20)
    .map(
      (tx) => `<tr>
        <td class="mono">${escHtml(tx.date)}</td>
        <td><strong>${escHtml(tx.name)}</strong> <span class="cell-code">${escHtml(tx.symbol || tx.assetKey)}</span></td>
        <td>${escHtml(tx.type === "buy" ? "买入" : tx.type === "reinvest" ? "红利再投" : tx.type === "sell" ? "卖出" : "现金分红")}</td>
        <td>${escHtml(CATEGORY_MAP[tx.category]?.label || tx.category)}</td>
        <td class="num mono">${tx.shares}</td>
        <td class="num mono">${tx.unitPrice}</td>
        <td class="num mono">${tx.fee}</td>
        <td class="muted">${escHtml(tx.note)}</td>
      </tr>`
    )
    .join("");

  return `<div class="v17-parse-summary">
    <span class="badge badge-ok">已识别：${escHtml(parsed.formatLabel)}</span>
    <span>解析有效 <strong>${parsed.transactions.length}</strong> 条</span>
    <span>· 去重后新增 <strong>${deduped.unique.length}</strong> 条</span>
    <span>· 已过滤重复 <strong>${deduped.duplicateCount}</strong> 条</span>
    ${parsed.skipped > 0 ? `<span>· 跳过无关/空行 ${parsed.skipped} 条</span>` : ""}
  </div>
  ${
    deduped.unique.length
      ? `<div class="table-wrap"><table class="data-table compact-table">
          <thead><tr><th>日期</th><th>标的 / 代码</th><th>类型</th><th>自动推断大类</th><th class="num">份额</th><th class="num">单价/净值</th><th class="num">费用</th><th>备注</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>`
      : `<div class="v9-alert-banner v9-alert-ok">所有解析记录均已存在于本机 FIFO 账本中（自动防重生效，无需重复导入）。</div>`
  }`;
}

export function initLifePlannerView(deps = {}) {
  const stmtHost = document.getElementById("sec-v17-statement-import");
  const lifeHost = document.getElementById("sec-v17-life-planner");
  if (!stmtHost && !lifeHost) return { refresh() {}, reload() {}, redrawTheme() {} };

  let plan = normalizeLifePlan(loadLocalJson(LIFE_PLAN_STORAGE_KEY, null));
  let lastParsed = null;
  let lastDeduped = null;
  let lastLifeRes = null;
  let worker = null;
  let workerBroken = false;
  let reqCounter = 0;

  const $ = (id) => document.getElementById(id);

  function savePlan() {
    saveLocalJson(LIFE_PLAN_STORAGE_KEY, plan);
    mirrorLocalToIdb().then(refreshStorageStatus).catch(() => {});
  }

  async function refreshStorageStatus() {
    const el = $("v17-idb-status-badge");
    const detail = $("v17-idb-detail");
    if (!el && !detail) return;
    const stats = await getSovereignStorageStats();
    if (el) {
      el.textContent = stats.idbAvailable
        ? `IndexedDB 主权双写就绪 (${stats.idbKeyCount} 项)`
        : "localStorage 兼容模式";
      el.className = `badge ${stats.idbAvailable ? "badge-ok" : "badge-neutral"}`;
    }
    if (detail) {
      const qTxt = stats.quotaMb != null ? `浏览器可用配额 ${stats.quotaMb} MB（当前已用 ${stats.usageMb ?? 0} MB）` : "纯本地事务存储";
      detail.textContent = `本机个人数据 ${stats.localKeyCount} 项（${stats.localKb} KB）已实时镜像至 IndexedDB (${stats.idbKeyCount} 项)，突破 5MB 同步存储上限；${qTxt}。`;
    }
  }

  function runLifeWorkerOrMain(payload) {
    if (typeof Worker === "undefined" || workerBroken || window.location?.protocol === "file:") {
      return Promise.resolve({ ...executeQuantJob("life_swr", payload), engine: "main" });
    }
    return new Promise((resolve) => {
      try {
        if (!worker) {
          worker = new Worker(new URL("../workers/quant.worker.js", import.meta.url), { type: "module" });
        }
        const myId = ++reqCounter;
        const onMsg = (ev) => {
          if (ev.data?.reqId !== myId) return;
          worker.removeEventListener("message", onMsg);
          worker.removeEventListener("error", onErr);
          if (ev.data.ok) resolve(ev.data.result);
          else resolve({ ...executeQuantJob("life_swr", payload), engine: "main" });
        };
        const onErr = () => {
          workerBroken = true;
          try { worker.terminate(); } catch (_) {}
          worker = null;
          resolve({ ...executeQuantJob("life_swr", payload), engine: "main" });
        };
        worker.addEventListener("message", onMsg);
        worker.addEventListener("error", onErr);
        worker.postMessage({ reqId: myId, task: "life_swr", payload });
      } catch (_) {
        workerBroken = true;
        resolve({ ...executeQuantJob("life_swr", payload), engine: "main" });
      }
    });
  }

  function renderEventsList() {
    const box = $("v17-life-events-list");
    if (!box) return;
    if (!plan.events.length) {
      box.innerHTML = `<span class="muted" style="font-size:12px">暂无自定义大额现金流节点（可点击下方添加购房/教育/养老金等节点）。</span>`;
      return;
    }
    box.innerHTML = plan.events
      .map(
        (ev, idx) => `<span class="v17-event-pill ${ev.amountCny < 0 ? "is-out" : "is-in"}">
          <strong>${ev.age}岁</strong> ${escHtml(ev.label)} (${ev.amountCny > 0 ? "+" : ""}${fmtWan(ev.amountCny)})
          <button type="button" class="v17-ev-del" data-v17-del-ev="${idx}" aria-label="删除节点">&times;</button>
        </span>`
      )
      .join("");
  }

  function syncLifeControls() {
    const set = (id, v) => { const el = $(id); if (el) el.value = String(v); };
    set("v17-age-now", plan.currentAge);
    set("v17-age-retire", plan.retireAge);
    set("v17-age-horizon", plan.horizonAge);
    set("v17-cur-assets", plan.currentAssetsCny);
    set("v17-monthly-save", plan.monthlySaveCny);
    set("v17-retire-spend", plan.annualRetireSpendCny);
    set("v17-inflation", plan.inflationPct);
    set("v17-profile", plan.profileId);
    renderEventsList();
  }

  function readLifeControls() {
    const num = (id, fb) => {
      const v = Number($(id)?.value);
      return Number.isFinite(v) ? v : fb;
    };
    plan = normalizeLifePlan({
      ...plan,
      currentAge: num("v17-age-now", plan.currentAge),
      retireAge: num("v17-age-retire", plan.retireAge),
      horizonAge: num("v17-age-horizon", plan.horizonAge),
      currentAssetsCny: num("v17-cur-assets", plan.currentAssetsCny),
      monthlySaveCny: num("v17-monthly-save", plan.monthlySaveCny),
      annualRetireSpendCny: num("v17-retire-spend", plan.annualRetireSpendCny),
      inflationPct: num("v17-inflation", plan.inflationPct),
      profileId: $("v17-profile")?.value || plan.profileId,
    });
    savePlan();
  }

  function renderLifeOutput(res) {
    if (!res) return;
    const s = res.summary;
    const setTxt = (id, t) => { const el = $(id); if (el) el.textContent = t; };
    setTxt("v17-kpi-survival", `${s.survivalPct.toFixed(1)}% (至 ${res.plan.horizonAge} 岁)`);
    setTxt("v17-kpi-retire-med", `${fmtWan(s.retireMedianCny)} (P10 ${fmtWan(s.retireP10Cny)})`);
    setTxt("v17-kpi-safe-swr", `${s.safeSwrPct.toFixed(1)}% / 年 (${s.swrYears}年≥90%存活)`);
    setTxt("v17-kpi-fire-target", `${fmtWan(s.fireTargetCny)}${s.impliedRetireWdRatePct != null ? ` (届时提领 ${s.impliedRetireWdRatePct}%)` : ""}`);

    const fanHost = $("v17-life-fan-host");
    if (fanHost) fanHost.innerHTML = buildLifeFanSvg(res);

    const swrHost = $("v17-swr-bar-host");
    if (swrHost) swrHost.innerHTML = buildSwrBarSvg(res);
  }

  async function runLifeSim() {
    readLifeControls();
    const res = await runLifeWorkerOrMain(plan);
    lastLifeRes = res;
    renderLifeOutput(res);
  }

  // Statement Importer bindings
  if (stmtHost) {
    const runParse = (raw) => {
      lastParsed = parseBrokerStatement(raw);
      const existing = loadLocalJson(STORAGE_KEYS.lots, []);
      lastDeduped = dedupeParsedTransactions(lastParsed.transactions, existing);
      const previewEl = $("v17-stmt-preview");
      if (previewEl) previewEl.innerHTML = buildStatementPreviewHtml(lastParsed, lastDeduped);
      const commitBtn = $("btn-v17-stmt-commit");
      if (commitBtn) commitBtn.disabled = !lastDeduped.unique.length;
    };

    stmtHost.addEventListener("click", (e) => {
      if (e.target.closest("#btn-v17-stmt-sample")) {
        const ta = $("v17-stmt-text");
        if (ta) ta.value = SAMPLE_BROKER_STATEMENT;
        runParse(SAMPLE_BROKER_STATEMENT);
      } else if (e.target.closest("#btn-v17-stmt-parse")) {
        runParse($("v17-stmt-text")?.value || "");
      } else if (e.target.closest("#btn-v17-stmt-file-btn")) {
        $("v17-stmt-file")?.click();
      } else if (e.target.closest("#btn-v17-stmt-commit")) {
        if (!lastDeduped?.unique?.length) return;
        const existing = loadLocalJson(STORAGE_KEYS.lots, []);
        const next = [...(Array.isArray(existing) ? existing : []), ...lastDeduped.unique];
        saveLocalJson(STORAGE_KEYS.lots, next);
        mirrorLocalToIdb().then(refreshStorageStatus).catch(() => {});
        const count = lastDeduped.unique.length;
        deps.onLedgerImported?.();
        const msg = $("v17-stmt-toast");
        if (msg) {
          msg.textContent = `已本地零上传导入 ${count} 笔无重复流水至 FIFO 账本并同步镜像至 IndexedDB！`;
          msg.classList.remove("hidden");
        }
        runParse($("v17-stmt-text")?.value || "");
      } else if (e.target.closest("#btn-v17-idb-sync")) {
        mirrorLocalToIdb().then((r) => {
          refreshStorageStatus();
          const msg = $("v17-stmt-toast");
          if (msg) {
            msg.textContent = r.supported
              ? `IndexedDB 主权镜像同步完成：已原子写入 ${r.mirroredCount} 项个人数据。`
              : "当前浏览器环境未启用 IndexedDB，保持 localStorage 运行。";
            msg.classList.remove("hidden");
          }
        });
      }
    });

    $("v17-stmt-file")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const ta = $("v17-stmt-text");
        if (ta) ta.value = txt;
        runParse(txt);
      } finally {
        e.target.value = "";
      }
    });
  }

  // Lifecycle SWR Sandbox bindings
  if (lifeHost) {
    lifeHost.addEventListener("click", (e) => {
      if (e.target.closest("#btn-v17-life-run")) {
        runLifeSim();
        return;
      }
      if (e.target.closest("#btn-v17-sync-ledger")) {
        const txs = loadLocalJson(STORAGE_KEYS.lots, []);
        const ledger = computeFifoLedger(Array.isArray(txs) ? txs : [], { refDateIso: todayIsoLocal() });
        if (ledger.summary.totalMarketValueCny > 0) {
          plan.currentAssetsCny = Math.round(ledger.summary.totalMarketValueCny);
          syncLifeControls();
          runLifeSim();
        }
        return;
      }
      if (e.target.closest("#btn-v17-add-event")) {
        const age = Number($("v17-ev-age")?.value);
        const label = String($("v17-ev-label")?.value || "").trim();
        const amt = Number($("v17-ev-amt")?.value);
        if (Number.isFinite(age) && label && Number.isFinite(amt) && amt !== 0) {
          plan.events.push({ age, label, amountCny: amt });
          plan = normalizeLifePlan(plan);
          if ($("v17-ev-label")) $("v17-ev-label").value = "";
          syncLifeControls();
          runLifeSim();
        }
        return;
      }
      const delBtn = e.target.closest("[data-v17-del-ev]");
      if (delBtn) {
        const idx = Number(delBtn.dataset.v17DelEv);
        if (Number.isInteger(idx) && idx >= 0 && idx < plan.events.length) {
          plan.events.splice(idx, 1);
          syncLifeControls();
          runLifeSim();
        }
      }
    });

    lifeHost.addEventListener("change", (e) => {
      if (e.target.id === "v17-profile") runLifeSim();
    });
  }

  // Initial render & background mirror to IndexedDB
  syncLifeControls();
  runLifeSim();
  mirrorLocalToIdb().then(refreshStorageStatus).catch(() => {});

  return {
    refresh() {
      refreshStorageStatus();
    },
    reload() {
      plan = normalizeLifePlan(loadLocalJson(LIFE_PLAN_STORAGE_KEY, null));
      syncLifeControls();
      runLifeSim();
      mirrorLocalToIdb().then(refreshStorageStatus).catch(() => {});
    },
    redrawTheme() {
      if (lastLifeRes) renderLifeOutput(lastLifeRes);
    },
  };
}
