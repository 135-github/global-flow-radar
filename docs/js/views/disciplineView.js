import { escHtml as h } from "../format.js";
import { today } from "../fundBook.js";
import {
  CONSTITUTION_RULES,
  DEFAULT_MOTTO,
  auditConstitution,
  effectiveConstitution,
  verifyRestraints,
} from "../constitution.js";
import { loadDiscoveryDaily } from "../data.js";
import { placeTool } from "./fundShelf.js";

const KIND_LABELS = {
  fomo: "高位克制",
  panic: "回撤稳守",
  switch: "忍住折腾",
};

export function openConstitution(host, trigger, book, latest, commit) {
  const c = effectiveConstitution(book);
  const audit = auditConstitution(book, { latest });
  const activeSet = new Set(c.rules);
  const dialog = document.createElement("dialog");
  dialog.className = "fj-desk cs-panel";
  dialog.setAttribute("aria-label", "个人投资宪法与复利初心");
  dialog.innerHTML = `<div class="fj-header"><div><small>守正护栏 · 仅存本机</small><h2>个人投资宪法</h2></div><button type="button" data-done>收起</button></div>
    <p class="cs-lead">复利最大的敌人不是波动，而是失控的情绪。把你的原则写在这里，每次新增投入或大额变动时自动对照校验，绝不替你锁死，但让你清清楚楚看见是否破戒。</p>
    <div class="cs-audit">
      <div class="cs-audit-head"><strong>当前自检：${audit.passedCount} / ${audit.totalActive} 项符合宪法</strong><small>${audit.hasWarnings ? "有待留意事项" : "全部守正绿灯"}</small></div>
      <div class="cs-audit-list">${audit.checks
        .map(
          (x) => `<div class="cs-check is-${x.status}"><b>${h(x.title)}</b><span>${h(x.detail)}</span></div>`
        )
        .join("")}</div>
    </div>
    <form class="cs-form">
      <label class="cs-field"><span>平台座右铭（显示在首页主卡片）</span>
        <input name="motto" type="text" maxlength="48" value="${h(c.motto)}" placeholder="${DEFAULT_MOTTO}">
      </label>
      <fieldset class="cs-rules"><legend>我的六条投资铁律（勾选即启用自动校验）</legend>
        ${CONSTITUTION_RULES.map(
          (r) => `<label class="cs-rule-row"><input type="checkbox" name="rule" value="${r.id}" ${activeSet.has(r.id) ? "checked" : ""}><span><b>${h(r.title)}</b><small>${h(r.desc)}</small></span></label>`
        ).join("")}
      </fieldset>
      <div class="cs-limits">
        <label>单一高波动卫星上限（%）<input name="maxSatellitePct" type="number" inputmode="numeric" min="5" max="50" step="1" value="${c.maxSatellitePct}"></label>
        <label>年度持仓变动上限（次）<input name="maxAnnualSwitches" type="number" inputmode="numeric" min="1" max="24" step="1" value="${c.maxAnnualSwitches}"></label>
      </div>
      <fieldset class="cs-purposes"><legend>复利回报的安稳与善意用途锚（合计 100%）</legend>
        ${c.purposes
          .map(
            (p, idx) => `<div class="cs-purpose-row">
              <input type="text" data-p-label="${idx}" maxlength="24" value="${h(p.label)}" aria-label="用途名称 ${idx + 1}">
              <label><input type="number" inputmode="numeric" data-p-pct="${idx}" min="0" max="100" step="1" value="${p.pct}" aria-label="用途比例 ${idx + 1}">%</label>
            </div>`
          )
          .join("")}
        <small data-p-sum role="status">当前合计 100%</small>
      </fieldset>
      <p class="cs-error" data-error role="alert"></p>
      <div class="cs-actions">
        <button type="submit" class="btn-primary">保存宪法到本机</button>
        <button type="button" class="ctrl-btn" data-reset-motto>恢复默认模板</button>
      </div>
    </form>`;

  const form = dialog.querySelector("form");
  const sumEl = dialog.querySelector("[data-p-sum]");
  const errEl = dialog.querySelector("[data-error]");
  const pctInputs = [...dialog.querySelectorAll("[data-p-pct]")];
  const labelInputs = [...dialog.querySelectorAll("[data-p-label]")];

  function checkPurposes() {
    const sum = pctInputs.reduce((s, el) => s + (Number.parseInt(el.value, 10) || 0), 0);
    sumEl.textContent = sum === 100 ? "当前合计 100%（已对齐）" : `当前合计 ${sum}%（须调整为 100%）`;
    sumEl.classList.toggle("is-bad", sum !== 100);
    return sum === 100;
  }
  form.oninput = () => {
    errEl.textContent = "";
    checkPurposes();
  };
  dialog.querySelector("[data-done]").onclick = () => dialog.close();
  dialog.querySelector("[data-reset-motto]").onclick = () => {
    form.elements.motto.value = DEFAULT_MOTTO;
    form.elements.maxSatellitePct.value = "15";
    form.elements.maxAnnualSwitches.value = "4";
    for (const cb of form.querySelectorAll('input[name="rule"]')) cb.checked = true;
    const defaults = [
      ["家庭应急安全垫", 50],
      ["父母 / 教育长期金", 40],
      ["年度超额善意回馈", 10],
    ];
    defaults.forEach(([lbl, pct], i) => {
      if (labelInputs[i]) labelInputs[i].value = lbl;
      if (pctInputs[i]) pctInputs[i].value = String(pct);
    });
    checkPurposes();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!checkPurposes()) {
      errEl.textContent = "复利用途比例合计必须等于 100%。";
      return;
    }
    const rules = [...form.querySelectorAll('input[name="rule"]:checked')].map((el) => el.value);
    const purposes = labelInputs.map((el, i) => ({
      id: c.purposes[i]?.id || `goal_${i + 1}`,
      label: el.value.trim(),
      pct: Number.parseInt(pctInputs[i].value, 10) || 0,
    }));
    const nextConstitution = {
      motto: form.elements.motto.value.trim() || DEFAULT_MOTTO,
      rules,
      maxSatellitePct: Number.parseInt(form.elements.maxSatellitePct.value, 10) || 15,
      maxAnnualSwitches: Number.parseInt(form.elements.maxAnnualSwitches.value, 10) || 4,
      purposes,
    };
    try {
      commit({ ...book, constitution: nextConstitution });
      dialog.close();
    } catch (err) {
      errEl.textContent = err.message || "保存失败，请核对输入。";
    }
  };
  dialog.onclose = () => dialog.remove();
  placeTool(dialog, host, trigger);
}

export function openCoolingGate(host, trigger, info, { onRestrain, onProceed }) {
  const dialog = document.createElement("dialog");
  dialog.className = "fd-dialog cs-gate";
  dialog.setAttribute("aria-label", "反人性冷静三问");
  dialog.innerHTML = `<div class="cs-gate-head"><span class="cs-gate-tag">${h(KIND_LABELS[info.kind] || "冷静提醒")}</span><h2>${h(info.headline)}</h2></div>
    <p class="cs-gate-reason">${h(info.reason)}</p>
    <ol class="cs-prompts">${info.prompts.map((p) => `<li>${h(p)}</li>`).join("")}</ol>
    <label class="cs-field"><span>写一句此刻的真实想法（选填 · 留给未来的自己复盘）</span>
      <input type="text" maxlength="160" data-gate-note placeholder="例如：忍住未追高，先按原计划把新钱留给防守端">
    </label>
    <div class="cs-actions">
      <button type="button" class="btn-primary" data-gate-restrain>先忍住 · 记入克制本</button>
      <button type="button" class="ctrl-btn" data-gate-proceed>已冷静核实 · 继续</button>
    </div>`;

  dialog.querySelector("[data-gate-restrain]").onclick = () => {
    const note = dialog.querySelector("[data-gate-note]").value.trim();
    dialog.close();
    onRestrain?.(note);
  };
  dialog.querySelector("[data-gate-proceed]").onclick = () => {
    dialog.close();
    onProceed?.();
  };
  dialog.onclose = () => dialog.remove();
  placeTool(dialog, host, trigger);
}

export async function openRestraints(host, trigger, book, latest) {
  const list = book?.restraints || [];
  const dialog = document.createElement("dialog");
  dialog.className = "fj-desk cs-panel";
  dialog.setAttribute("aria-label", "守正克制本");
  const renderRows = (rows) => {
    if (!rows.length) {
      return `<div class="cs-empty"><p>还没有克制记录。下次在估值偏高想追涨、或回撤剧烈想仓皇离场时，冷静三问会帮你把每一次「管住手」的瞬间留存下来，并用后续真实净值验证定力的价值。</p></div>`;
    }
    return `<div class="cs-restraint-list">${rows
      .slice()
      .reverse()
      .map(
        (r) => `<article class="cs-restraint-item">
          <div class="cs-r-head"><span class="cs-gate-tag">${h(KIND_LABELS[r.kind] || "克制")}</span><strong>${h(r.name)}${r.code ? " · " + h(r.code) : ""}</strong><time>${h(r.date)}</time></div>
          ${r.note ? `<p class="cs-r-note">「${h(r.note)}」</p>` : ""}
          <small class="cs-r-verify">${h(r.reviewStatus)}${r.refDays ? ` · 已过 ${r.refDays} 天` : ""}</small>
        </article>`
      )
      .join("")}</div>`;
  };
  dialog.innerHTML = `<div class="fj-header"><div><small>做好人 · 守纪律的真实证据</small><h2>守正克制本（${list.length} 条）</h2></div><button type="button" data-done>收起</button></div>
    <p class="cs-lead">每一次没有冲动追高、没有恐慌割离，都是对复利最宝贵的保护。系统会用公开净值自动对照后续走势。</p>
    <div data-r-body>${renderRows(verifyRestraints(list, null, today()))}</div>`;
  dialog.querySelector("[data-done]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  placeTool(dialog, host, trigger);

  if (list.some((x) => x.code)) {
    const daily = await loadDiscoveryDaily().catch(() => null);
    if (dialog.open && daily && (!latest?.batch_id || !daily.batch_id || daily.batch_id === latest.batch_id)) {
      dialog.querySelector("[data-r-body]").innerHTML = renderRows(verifyRestraints(list, daily, today()));
    }
  }
}
