/**
 * Global Flow Radar v4 — Local Allocation Calculator & What-If Stress Test Sandbox
 */

import { badgeHtml, escHtml, fmtNum, fmtSigned, isValidNum, valClass } from "./format.js";

const CALC_STORAGE_KEY = "gfr_calc_v3";

const EQUAL_PRESET = [
  { id: "bond_short", name: "短期利率债 / 现金类", color: "#5D9CEC", amount: 0, target: 20 },
  { id: "bond_mid", name: "中长期利率 / 纯债类", color: "#4375B8", amount: 0, target: 20 },
  { id: "us_eq", name: "海外大盘股票指数", color: "#E05A6A", amount: 0, target: 20 },
  { id: "cn_eq", name: "境内大盘 / 红利指数", color: "#24B38A", amount: 0, target: 20 },
  { id: "gold", name: "黄金 / 避险商品", color: "#CFAF70", amount: 0, target: 20 },
];

const CLASSIC_60_30_10_PRESET = [
  { id: "bond_short", name: "短期利率债 / 现金类", color: "#5D9CEC", amount: 0, target: 25 },
  { id: "bond_mid", name: "中长期利率 / 纯债类", color: "#4375B8", amount: 0, target: 35 },
  { id: "us_eq", name: "海外大盘股票指数", color: "#E05A6A", amount: 0, target: 15 },
  { id: "cn_eq", name: "境内大盘 / 红利指数", color: "#24B38A", amount: 0, target: 15 },
  { id: "gold", name: "黄金 / 避险商品", color: "#CFAF70", amount: 0, target: 10 },
];

export function initCalculator() {
  const rowsEl = document.getElementById("calc-rows");
  const inflowInput = document.getElementById("calc-inflow");
  if (!rowsEl) return;

  let rows = loadRows();
  function loadRows() {
    try {
      const raw = JSON.parse(localStorage.getItem(CALC_STORAGE_KEY) || "null");
      if (Array.isArray(raw) && raw.length === EQUAL_PRESET.length) {
        return EQUAL_PRESET.map((def, i) => ({
          ...def,
          amount: isValidNum(raw[i]?.amount) ? Math.max(0, Number(raw[i].amount)) : 0,
          target: isValidNum(raw[i]?.target) ? Math.max(0, Number(raw[i].target)) : def.target,
        }));
      }
    } catch (_) {}
    return EQUAL_PRESET.map((x) => ({ ...x }));
  }

  function persist() {
    try { localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify(rows.map(({ id, amount, target }) => ({ id, amount, target })))); } catch (_) {}
  }

  function renderInputs() {
    rowsEl.innerHTML = rows
      .map(
        (r, idx) => `<div class="calc-row">
          <div class="calc-name-wrap"><span class="calc-swatch" style="background:${r.color}"></span><strong>${escHtml(r.name)}</strong></div>
          <div class="calc-field"><label>当前市值 (元)</label><input class="num-input" data-idx="${idx}" data-field="amount" type="number" min="0" step="100" value="${r.amount}" /></div>
          <div class="calc-field"><label>目标 (%)</label><input class="num-input" data-idx="${idx}" data-field="target" type="number" min="0" max="100" step="5" value="${r.target}" /></div>
        </div>`
      )
      .join("");
  }

  function renderOutput() {
    const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const targetSum = rows.reduce((s, r) => s + (Number(r.target) || 0), 0);
    const inflow = Math.max(0, Number(inflowInput?.value) || 0);

    document.getElementById("calc-total-chip").textContent = `合计：¥${fmtNum(total, 2)}`;
    const sumEl = document.getElementById("calc-sum-status");
    sumEl.className = Math.abs(targetSum - 100) < 0.01 ? "sum-status" : "sum-status warn";
    sumEl.textContent =
      Math.abs(targetSum - 100) < 0.01
        ? "目标权重合计：100.0%（纯数学比例测算，不构成配置建议）"
        : `当前目标权重合计为 ${targetSum.toFixed(1)}%，请调整至 100%。`;

    const donutEl = document.getElementById("calc-donut");
    const size = 150, rad = 52, cx = 75, cy = 75, circ = 2 * Math.PI * rad;
    let offset = 0;
    const slices = total > 0
      ? rows.map((r) => {
          const frac = r.amount / total;
          if (frac <= 0) return "";
          const dash = frac * circ;
          const s = `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${r.color}" stroke-width="18" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
          offset += dash;
          return s;
        }).join("")
      : `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="var(--border-strong)" stroke-width="18" />`;

    const leg = rows.map((r) => {
      const pct = total > 0 ? (r.amount / total) * 100 : 0;
      return `<div class="donut-leg-row"><span><i class="calc-swatch" style="background:${r.color};display:inline-block;margin-right:6px"></i>${escHtml(r.name)}</span><span><strong>${pct.toFixed(1)}%</strong></span></div>`;
    }).join("");

    donutEl.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${slices}<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="var(--text-sec)" font-size="10.5">当前市值</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="700">¥${Math.round(total).toLocaleString("en-US")}</text></svg><div class="donut-legend">${leg}</div>`;

    const futureTotal = total + inflow;
    const norm = targetSum > 0 ? targetSum : 100;
    const calcs = rows.map((r) => {
      const targetAmt = futureTotal * (r.target / norm);
      const deficit = Math.max(0, targetAmt - r.amount);
      const curPct = total > 0 ? (r.amount / total) * 100 : 0;
      return { ...r, deficit, diffPct: total > 0 ? curPct - r.target : 0, delta: targetAmt - r.amount };
    });
    const totalDef = calcs.reduce((s, c) => s + c.deficit, 0);

    document.getElementById("calc-result-list").innerHTML = calcs
      .map((c) => {
        const tag = total === 0 ? badgeHtml("待输入", "missing") : c.diffPct >= 5 ? badgeHtml(`高于目标 +${c.diffPct.toFixed(1)}%`, "warn") : c.diffPct <= -5 ? badgeHtml(`低于目标 ${c.diffPct.toFixed(1)}%`, "low") : badgeHtml("±5%内", "neutral");
        const addAmt = inflow > 0 && totalDef > 0 ? (c.deficit / totalDef) * inflow : 0;
        const txt = inflow > 0 ? `新增 ¥${fmtNum(inflow, 0)} 按缺口分摊：<strong>¥${fmtNum(Math.round(addAmt), 0)}</strong>` : total > 0 ? `与目标差额：<strong>${fmtSigned(Math.round(c.delta), 0, " 元")}</strong>` : "输入市值后自动测算。";
        return `<div class="rebal-row"><div class="rebal-top"><strong>${escHtml(c.name)}</strong>${tag}</div><div class="muted">${txt}</div></div>`;
      })
      .join("");

    renderStressSandbox();
  }

  // ==================== WHAT-IF STRESS TEST SANDBOX ====================
  const simUs = document.getElementById("sim-us");
  const simCn = document.getElementById("sim-cn");
  const simRate = document.getElementById("sim-rate");
  const simGold = document.getElementById("sim-gold");

  function renderStressSandbox() {
    const out = document.getElementById("sandbox-output");
    const note = document.getElementById("sandbox-basis-note");
    if (!out || !simUs || !simCn || !simRate || !simGold) return;

    const usPct = Number(simUs.value) || 0;
    const cnPct = Number(simCn.value) || 0;
    const rateBp = Number(simRate.value) || 0;
    const goldPct = Number(simGold.value) || 0;

    document.getElementById("val-sim-us").textContent = `${usPct >= 0 ? "+" : ""}${usPct}%`;
    document.getElementById("val-sim-cn").textContent = `${cnPct >= 0 ? "+" : ""}${cnPct}%`;
    document.getElementById("val-sim-rate").textContent = `${rateBp >= 0 ? "+" : ""}${rateBp} bp`;
    document.getElementById("val-sim-gold").textContent = `${goldPct >= 0 ? "+" : ""}${goldPct}%`;

    const realTotal = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const targetSum = rows.reduce((s, r) => s + (Number(r.target) || 0), 0) || 100;
    const useDemoBase = realTotal <= 0;
    const baseTotal = useDemoBase ? 100000 : realTotal;

    if (note) {
      note.textContent = useDemoBase
        ? "当前上方持仓市值为 ¥0，沙盒默认按假设本金 ¥100,000 × 上方目标权重推演（输入实际市值后自动切换）"
        : `当前沙盒基于上方已输入实际总市值 ¥${fmtNum(realTotal, 2)} 进行纯数学情景推演`;
    }

    // Approximate modified duration: short bond ~2.0Y, mid-long bond ~5.5Y; deltaP% approx -D * (deltaBp / 100)
    const shockMap = {
      bond_short: -2.0 * (rateBp / 100.0),
      bond_mid: -5.5 * (rateBp / 100.0),
      us_eq: usPct,
      cn_eq: cnPct,
      gold: goldPct,
    };

    const impacts = rows.map((r) => {
      const amt = useDemoBase ? baseTotal * ((Number(r.target) || 0) / targetSum) : Number(r.amount) || 0;
      const shockPct = shockMap[r.id] || 0;
      const pnl = amt * (shockPct / 100.0);
      return { ...r, amt, shockPct, pnl };
    });

    const totalPnl = impacts.reduce((s, x) => s + x.pnl, 0);
    const totalPct = baseTotal > 0 ? (totalPnl / baseTotal) * 100.0 : 0;
    const newTotal = baseTotal + totalPnl;
    const maxAbsPnl = Math.max(1, ...impacts.map((x) => Math.abs(x.pnl)));

    out.innerHTML = `
      <div class="sim-summary-grid">
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">组合模拟收益率</div>
          <div class="sim-kpi-val ${valClass(totalPct)}">${fmtSigned(totalPct, 2, "%")}</div>
        </div>
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">模拟盈亏金额</div>
          <div class="sim-kpi-val ${valClass(totalPnl)}">${fmtSigned(Math.round(totalPnl), 0, " 元")}</div>
        </div>
        <div class="sim-kpi">
          <div class="sim-kpi-lbl">情景后模拟市值</div>
          <div class="sim-kpi-val">¥${fmtNum(Math.round(newTotal), 0)}</div>
        </div>
      </div>
      <div class="sim-bars">
        ${impacts
          .map((x) => {
            const w = Math.min(100, (Math.abs(x.pnl) / maxAbsPnl) * 100);
            const barColor = x.pnl > 0 ? "var(--up)" : x.pnl < 0 ? "var(--down)" : "var(--text-dim)";
            return `<div class="sim-bar-row">
              <div class="sim-bar-head">
                <span><i class="calc-swatch" style="background:${x.color};display:inline-block;margin-right:6px"></i>${escHtml(x.name)} <span class="muted">(${fmtSigned(x.shockPct, 2, "%")})</span></span>
                <strong class="${valClass(x.pnl)}">${fmtSigned(Math.round(x.pnl), 0, " 元")}</strong>
              </div>
              <div class="sim-bar-track"><div class="sim-bar-fill" style="width:${w.toFixed(1)}%;background:${barColor}"></div></div>
            </div>`;
          })
          .join("")}
      </div>`;
  }

  [simUs, simCn, simRate, simGold].forEach((el) => el?.addEventListener("input", renderStressSandbox));
  document.querySelectorAll("[data-scenario]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sc = btn.dataset.scenario;
      if (!simUs || !simCn || !simRate || !simGold) return;
      if (sc === "eq_crash") {
        simUs.value = "-25"; simCn.value = "-25"; simRate.value = "-30"; simGold.value = "8";
      } else if (sc === "rate_up") {
        simUs.value = "-6"; simCn.value = "-4"; simRate.value = "80"; simGold.value = "-4";
      } else if (sc === "rate_down") {
        simUs.value = "5"; simCn.value = "8"; simRate.value = "-50"; simGold.value = "6";
      } else {
        simUs.value = "0"; simCn.value = "0"; simRate.value = "0"; simGold.value = "0";
      }
      renderStressSandbox();
    });
  });

  rowsEl.addEventListener("input", (e) => {
    const inp = e.target.closest("input[data-idx]");
    if (!inp) return;
    rows[Number(inp.dataset.idx)][inp.dataset.field] = Math.max(0, Number(inp.value) || 0);
    persist();
    renderOutput();
  });
  inflowInput?.addEventListener("input", renderOutput);
  document.querySelectorAll("[data-inflow]").forEach((btn) => btn.addEventListener("click", () => { inflowInput.value = btn.dataset.inflow; renderOutput(); }));
  document.getElementById("btn-preset-equal")?.addEventListener("click", () => { rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 2000 })); persist(); renderInputs(); renderOutput(); });
  document.getElementById("btn-preset-classic")?.addEventListener("click", () => { rows = CLASSIC_60_30_10_PRESET.map((x, i) => ({ ...x, amount: [2500, 3500, 1500, 1500, 1000][i] })); persist(); renderInputs(); renderOutput(); });
  document.getElementById("btn-clear-local")?.addEventListener("click", () => { localStorage.removeItem(CALC_STORAGE_KEY); rows = EQUAL_PRESET.map((x) => ({ ...x, amount: 0 })); inflowInput.value = "0"; renderInputs(); renderOutput(); });

  renderInputs();
  renderOutput();

  return {
    syncFromPortfolio(categoryTotals) {
      if (!categoryTotals || typeof categoryTotals !== "object") return;
      rows = rows.map((r) => ({
        ...r,
        amount: Number((Number(categoryTotals[r.id]) || 0).toFixed(2)),
      }));
      persist();
      renderInputs();
      renderOutput();
    },
  };
}
