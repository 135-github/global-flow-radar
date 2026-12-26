import { openSection } from "../navigation.js";
/**
 * Global Flow Radar V10.0 — Active Sentinel, Weekly IC Brief Archive & Verifiable Copilot View
 * Renders 3 modules inside #panel-sentinel (#/tab/sentinel):
 *  1. #sec-v10-sentinel : Active Sentinel condition engine (repo rules + local custom rules + Webhook guide)
 *  2. #sec-v10-briefs   : Automated Weekly IC Brief static HTML archive gallery
 *  3. #sec-v10-copilot  : Citation-Grounded Research Copilot (Zero-Key built-in + optional BYOK / Ollama)
 */

import { badgeHtml, escHtml, fmtNum, fmtSigned, isValidNum } from "../format.js";
import { loadBriefsIndex, loadInstitutionsData, loadMacroData, loadPositioningData, loadSentinelData } from "../data.js";
import { loadLocalJson, saveLocalJson } from "../wealthOs.js";
import { loadLiveFifoLedger } from "../services/wealthContext.js";
import { buildBookLensesHtml, evaluateBookLenses } from "../bookLenses.js";
import {
  COPILOT_MODES,
  SENTINEL_METRIC_OPTIONS,
  SENTINEL_STORAGE_KEY,
  auditCopilotResponse,
  buildCopilotPrompt,
  buildGroundedContextPacket,
  callByokProvider,
  evaluateLocalSentinelRules,
  generateDeterministicBrief,
  generateIcDebate,
} from "../copilotEngine.js";

/**
 * Pure HTML builder for Sentinel rule evaluation table rows.
 */
export function buildSentinelRulesHtml(rows) {
  if (!Array.isArray(rows) || !rows.length) {
    return `<tr><td colspan="7" class="empty-cell">还没有预警规则。</td></tr>`;
  }
  return rows
    .map((r) => {
      const badge =
        r.status === "triggered"
          ? badgeHtml("已触发观察", "warn")
          : r.status === "normal"
            ? badgeHtml("常规区间", "ok")
            : r.status === "disabled"
              ? badgeHtml("已暂停", "neutral")
              : badgeHtml("数据暂缺", "missing");
      const originTag = r._local
        ? `<span class="badge badge-neutral">本机规则</span>`
        : `<span class="badge badge-ok">云端</span>`;
      const ops = r._local
        ? `<button class="ctrl-btn btn-xs" type="button" data-sent-toggle="${escHtml(r.id)}">${r.enabled ? "暂停" : "启用"}</button>
           <button class="ctrl-btn btn-xs btn-danger" type="button" data-sent-del="${escHtml(r.id)}">删除</button>`
        : `<a class="ext-link-btn" href="${escHtml(r.source_url || "#/tab/overview")}" ${String(r.source_url || "").startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""}>核验 &#8599;</a>`;
      return `
        <tr class="${r.triggered ? "v10-row-triggered" : ""}">
          <td>${badge}</td>
          <td class="sticky-col">
            <div class="cell-primary">${escHtml(r.name)} ${originTag}</div>
            <div class="cell-code">${escHtml(r.category || "综合")} · ${escHtml(r.note || r.metric)}</div>
          </td>
          <td class="num"><strong>${escHtml(r.actual_text || "—")}</strong></td>
          <td class="num"><span class="muted">${escHtml(r.threshold_text || "—")}</span></td>
          <td>${escHtml(r.as_of || "—")}</td>
          <td class="num" style="white-space:nowrap">${ops}</td>
        </tr>`;
    })
    .join("");
}

/**
 * Pure HTML builder for Weekly IC Brief archive cards.
 */
export function buildBriefArchiveHtml(indexDoc) {
  const items = Array.isArray(indexDoc?.items) ? indexDoc.items : [];
  if (!items.length) {
    return `<div class="chart-empty" style="min-height:84px">暂无归档周报。每周六 08:30 (UTC+8) GitHub Actions 将自动生成并归档一期「全球资金周报」。</div>`;
  }
  return items
    .map((it) => {
      const h = it.highlights || {};
      const pills = [
        isValidNum(h.cn_temp) ? `A股温度 ${Number(h.cn_temp).toFixed(1)}` : null,
        isValidNum(h.us_temp) ? `美股温度 ${Number(h.us_temp).toFixed(1)}` : null,
        isValidNum(h.cn_10y) ? `中债10Y ${Number(h.cn_10y).toFixed(3)}%` : null,
        isValidNum(h.us_10y) ? `美债10Y ${Number(h.us_10y).toFixed(3)}%` : null,
        isValidNum(h.broad_5d_yi) ? `宽基5日 ${fmtSigned(h.broad_5d_yi, 1, "亿")}` : null,
        isValidNum(h.us_net_liq_t) ? `美元净流动性 $${Number(h.us_net_liq_t).toFixed(2)}T` : null,
        isValidNum(h.triggered_count) ? `哨兵触发 ${h.triggered_count} 项` : null,
      ].filter(Boolean);
      const href = String(it.path || `./briefs/${it.week_id}.html`);
      return `
        <article class="v10-brief-card">
          <div class="v10-brief-top">
            <div>
              <span class="badge badge-ok">${escHtml(it.week_id)}</span>
              <strong>${escHtml(it.title || it.week_id)}</strong>
              <div class="cell-code">批次 ${escHtml(it.batch_id || "—")} · 数据截至 ${escHtml(it.as_of || "—")}</div>
            </div>
            <a class="ctrl-btn active" href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">打开静态周报 (支持打印/PDF) &#8599;</a>
          </div>
          <div class="v9-snap-strip">
            ${pills.map((p) => `<span class="v9-snap-chip">${escHtml(p)}</span>`).join("")}
          </div>
        </article>`;
    })
    .join("");
}

/**
 * Pure HTML builder for grounded citation fact chips [D1]..[Dn].
 */
export function buildCopilotFactsChipsHtml(packet) {
  const facts = packet?.facts || [];
  if (!facts.length) return `<span class="muted">等待加载已核验快照...</span>`;
  return Array.from(new Map(facts.map(f=>[f.id,f])).values(),f=>
    `<div class="answer-fact" tabindex="-1" id="answer-${escHtml(f.id)}">
      <strong>[${escHtml(f.id)}]</strong><span>${escHtml(f.label)} · ${escHtml(f.valueText)}</span>
      <small>${escHtml(f.source)} · ${escHtml(f.asOf)}</small>
    </div>`).join("");
}

/**
 * Pure HTML builder for post-response citation & compliance audit bar.
 */
export function buildCopilotAuditHtml(audit, engineLabel = "内置可核验引擎") {
  if (!audit) return "";
  const citeBadge =
    audit.verifiedCount > 0 && audit.unknownIds.length === 0
      ? badgeHtml(`已匹配 ${audit.verifiedCount} 个数据编号`, "ok")
      : audit.unknownIds.length > 0
        ? badgeHtml(`未匹配的编号 ${audit.unknownIds.join(",")}`, "warn")
        : badgeHtml("这段文字没有引用数据编号", "neutral");
  const compBadge =
    audit.adviceFlagCount === 0
      ? badgeHtml("未发现倾向性措辞", "ok")
      : badgeHtml(`第三方模型输出含 ${audit.adviceFlagCount} 处倾向性措辞，请独立核验`, "warn");
  return `
    <div class="v10-audit-bar">
      <span class="muted">生成方式 · <strong>${escHtml(engineLabel)}</strong></span>
      ${citeBadge}
      ${compBadge}
    </div>`;
}

/**
 * Render simple safe markdown subset (headings, bold, blockquote, lists) into escaped HTML.
 */
export function renderSafeBriefMarkdown(mdText) {
  const lines = String(mdText || "").split(/\r?\n/);
  const out = [];
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      out.push(`<div class="v10-md-sp"></div>`);
      continue;
    }
    let safe = escHtml(line)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[(D\d+)\]/g, `<button type="button" class="v10-cite-pill" data-cite="$1" aria-label="核对数据 $1">[$1]</button>`);
    if (safe.startsWith("### ")) {
      out.push(`<h4 class="v10-md-h4">${safe.slice(4)}</h4>`);
    } else if (safe.startsWith("&gt; ")) {
      out.push(`<div class="v10-md-quote">${safe.slice(5)}</div>`);
    } else if (/^\s*-\s+/.test(line)) {
      out.push(`<div class="v10-md-li">${safe.replace(/^\s*-\s+/, "• ")}</div>`);
    } else {
      out.push(`<p class="v10-md-p">${safe}</p>`);
    }
  }
  return out.join("");
}

export function buildIcDebateHtml(debate) {
  if (!debate || !Array.isArray(debate.seats) || !debate.seats.length) return "";
  const cards = debate.seats
    .map((s) => {
      const items = (s.points || [])
        .map((p) => {
          const safe = escHtml(p).replace(/\[(D\d+)\]/g, `<button type="button" class="v10-cite-pill" data-cite="$1" aria-label="核对数据 $1">[$1]</button>`);
          return `<li>${safe}</li>`;
        })
        .join("");
      return `<article class="v18-ic-seat v18-seat-${escHtml(s.id)}">
        <div class="v18-ic-head">
          <strong>${escHtml(s.role)}</strong>
          <span class="badge badge-neutral">${escHtml(s.badge)}</span>
        </div>
        <ul class="v18-ic-list">${items}</ul>
      </article>`;
    })
    .join("");
  return `<div class="v18-ic-header">
    <strong>从三个角度看这个问题</strong>
    <span class="muted">议题：「${escHtml(debate.topic || "")}」 · 批次 ${escHtml(debate.batch_id || "—")} · 截至 ${escHtml(debate.trade_date || "—")}</span>
  </div>
  <div class="v18-ic-grid">${cards}</div>`;
}

/**
 * Initialize interactive V10.0 Sentinel, Weekly IC Brief Archive & Verifiable Copilot controller.
 */
export function initSentinelCopilotView({ getLatest, getCatalog, getRtQuotes } = {}) {
  const root = document.getElementById("sec-v10-sentinel");
  if (!root) return { activate: () => {}, reset: () => {}, redrawTheme: () => {} };

  const ui = {
    loaded: false,
    loading: false,
    macro: null,
    positioning: null,
    institutions: null,
    sentinel: null,
    briefs: null,
    bookReport: null,
    localRules: loadLocalRules(),
    mode: "plain_explainer",
    includeWealth: false,
    lastPacket: null,
    customByokRendered: false,
  };

  function loadLocalRules() {
    const raw = loadLocalJson(SENTINEL_STORAGE_KEY, []);
    return Array.isArray(raw) ? raw : [];
  }

  function saveLocalRules() {
    saveLocalJson(SENTINEL_STORAGE_KEY, ui.localRules);
  }

  function getOptionalWealthSummary() {
    if (!ui.includeWealth) return null;
    const ledger = loadLiveFifoLedger({
      latest: getLatest?.(),
      catalog: getCatalog?.(),
      rtQuotes: getRtQuotes?.() || {},
    });
    return ledger?.summary || null;
  }

  function populateMetricSelect() {
    const sel = document.getElementById("v10-rule-metric");
    if (!sel || sel.options.length > 0) return;
    for (const optDef of SENTINEL_METRIC_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = optDef.metric;
      opt.textContent = `${optDef.label} (${optDef.unit})`;
      sel.appendChild(opt);
    }
    const first = SENTINEL_METRIC_OPTIONS[0];
    const opEl = document.getElementById("v10-rule-op");
    const valEl = document.getElementById("v10-rule-val");
    if (opEl) opEl.value = first.defaultOp;
    if (valEl) valEl.value = String(first.defaultVal);
  }

  function renderSentinelSection() {
    populateMetricSelect();
    const latest = getLatest?.();
    const repoRows = (ui.sentinel?.results || []).map((r) => ({ ...r, _local: false }));
    const localEval = evaluateLocalSentinelRules(ui.localRules, latest, ui.macro, ui.positioning);
    const localRows = localEval.results.map((r) => ({ ...r, _local: true }));
    const allRows = [...repoRows, ...localRows];

    const triggeredTotal = allRows.filter((r) => r.triggered).length;
    const enabledTotal = allRows.filter((r) => r.enabled).length;
    const normalTotal = allRows.filter((r) => r.status === "normal").length;

    const kpiEl = document.getElementById("v10-sentinel-kpis");
    if (kpiEl) {
      kpiEl.innerHTML = `
        <div class="v9-kpi-box">
          <span class="muted">已触发</span>
          <strong class="${triggeredTotal > 0 ? "val-up" : ""}">${triggeredTotal} / ${enabledTotal}</strong>
          <span class="muted">按设定条件核对</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">云端规则</span>
          <strong>${repoRows.length} 条</strong>
          <span class="muted">批次 ${escHtml(ui.sentinel?.batch_id || latest?.batch_id || "—")}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">本机规则</span>
          <strong>${localRows.length} 条</strong>
          <span class="muted">仅保存在当前浏览器</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">未触发</span>
          <strong>${normalTotal} 条</strong>
          <span class="muted">截至 ${escHtml(ui.sentinel?.as_of || latest?.meta?.trade_date || "—")}</span>
        </div>`;
    }

    const tbody = document.getElementById("v10-sentinel-tbody");
    if (tbody) {
      tbody.innerHTML = buildSentinelRulesHtml(allRows);
      tbody.querySelectorAll("[data-sent-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.sentToggle;
          ui.localRules = ui.localRules.map((r) => (r.id === id ? { ...r, enabled: r.enabled === false } : r));
          saveLocalRules();
          renderSentinelSection();
        });
      });
      tbody.querySelectorAll("[data-sent-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.sentDel;
          ui.localRules = ui.localRules.filter((r) => r.id !== id);
          saveLocalRules();
          renderSentinelSection();
        });
      });
    }
  }

  function renderBriefsSection() {
    const listEl = document.getElementById("v10-briefs-list");
    const badgeEl = document.getElementById("v10-briefs-badge");
    const count = ui.briefs?.items?.length || 0;
    if (badgeEl) {
      badgeEl.className = `badge ${count > 0 ? "badge-ok" : "badge-neutral"}`;
      badgeEl.textContent = count > 0 ? `已归档 ${count} 期` : "待首次归档";
    }
    if (listEl) listEl.innerHTML = buildBriefArchiveHtml(ui.briefs);
  }

  function renderBookLensesSection() {
    const bodyEl = document.getElementById("v19-bl-body");
    if (!bodyEl) return;
    const report = evaluateBookLenses({
      latest: getLatest?.(),
      macro: ui.macro,
      positioning: ui.positioning,
      institutions: ui.institutions,
    });
    ui.bookReport = report;
    const badgeEl = document.getElementById("v19-bl-badge");
    if (badgeEl && report?.summary) {
      badgeEl.textContent = `量化 ${report.summary.quantWeightPct}% · 框架 ${report.summary.frameworkWeightPct}%`;
      badgeEl.className = `badge ${report.summary.warnCount >= 3 ? "badge-warn" : "badge-ok"}`;
    }
    bodyEl.innerHTML = buildBookLensesHtml(report);
  }

  function refreshCopilotContext() {
    const packet = buildGroundedContextPacket({
      latest: getLatest?.(),
      macro: ui.macro,
      positioning: ui.positioning,
      sentinel: ui.sentinel,
      wealthSummary: getOptionalWealthSummary(),
      institutions: ui.institutions,
    });
    ui.lastPacket = packet;
    return packet;
  }

  // Pin citations to the snapshot behind the answer, even if a refresh finishes later.
  function renderCopilotOutput(text, engineLabel, debateObj = null, packet = ui.lastPacket) {
    const facts = document.getElementById("v10-copilot-facts");
    if (facts) facts.innerHTML = buildCopilotFactsChipsHtml(packet);
    const audit = auditCopilotResponse(text, packet);
    const auditEl = document.getElementById("v10-copilot-audit");
    const outEl = document.getElementById("v10-copilot-output");
    if (auditEl) auditEl.innerHTML = buildCopilotAuditHtml(audit, engineLabel);
    if (outEl) {
      outEl.dataset.renderedOnce = "1";
      outEl.innerHTML = debateObj ? buildIcDebateHtml(debateObj) : renderSafeBriefMarkdown(text);
      for (const btn of outEl.querySelectorAll("[data-cite]")) {
        if (!document.getElementById("answer-"+btn.dataset.cite)) {
          btn.disabled=true; btn.title="未找到对应的数据";
        }
      }
    }
  }

  function renderCurrentModeOutput() {
    const packet = refreshCopilotContext();
    if (!packet.facts.length) return;
    const input = document.getElementById("v10-copilot-input")?.value || "";
    ui.customByokRendered = false;
    if (ui.mode === "ic_debate") {
      const debate = generateIcDebate(packet, input);
      renderCopilotOutput(debate.markdown, "三方观点", debate);
    } else {
      renderCopilotOutput(generateDeterministicBrief(ui.mode, packet, input), "本机解读");
    }
  }

  function renderAll() {
    renderSentinelSection();
    renderBriefsSection();
    renderBookLensesSection();
    const packet = refreshCopilotContext();
    const outEl = document.getElementById("v10-copilot-output");
    if (outEl && !ui.customByokRendered && packet.facts.length) {
      renderCurrentModeOutput();
    }
  }

  document.getElementById("v10-copilot-output")?.addEventListener("click",event=>{
    const btn = event.target.closest("[data-cite]");
    if (!btn) return;
    const box = document.getElementById("answer-sources");
    const fact = document.getElementById("answer-"+btn.dataset.cite);
    if (!fact || !box) return;
    box.open=true;
    fact.focus({preventScroll:true});
    fact.scrollIntoView({block:"center",behavior:"instant"});
  });

  document.getElementById("v10-rule-metric")?.addEventListener("change", (e) => {
    const hit = SENTINEL_METRIC_OPTIONS.find((x) => x.metric === e.target.value);
    if (!hit) return;
    const opEl = document.getElementById("v10-rule-op");
    const valEl = document.getElementById("v10-rule-val");
    if (opEl) opEl.value = hit.defaultOp;
    if (valEl) valEl.value = String(hit.defaultVal);
  });

  document.getElementById("v10-rule-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const metric = document.getElementById("v10-rule-metric")?.value || "";
    const meta = SENTINEL_METRIC_OPTIONS.find((x) => x.metric === metric) || { label: metric, unit: "", category: "自定义" };
    const operator = document.getElementById("v10-rule-op")?.value || "<=";
    const threshold = Number(document.getElementById("v10-rule-val")?.value);
    if (!Number.isFinite(threshold)) return;
    const customName = document.getElementById("v10-rule-name")?.value?.trim();
    ui.localRules.push({
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: customName || `${meta.label} ${operator} ${threshold}${meta.unit}`,
      category: meta.category,
      metric,
      operator,
      threshold,
      unit: meta.unit,
      enabled: true,
      note: "本机自定义观察阈值（可导出同步至 config/sentinel_rules.json）",
      source_url: "#/tab/sentinel",
    });
    saveLocalRules();
    e.target.reset();
    populateMetricSelect();
    renderSentinelSection();
  });

  document.getElementById("btn-v10-copy-brief")?.addEventListener("click", async () => {
    const text = ui.sentinel?.brief_text || "暂无已生成的哨兵简报文本。";
    const notice = document.getElementById("v10-sent-notice");
    try {
      await navigator.clipboard.writeText(text);
      if (notice) { notice.textContent = "已复制预警简报。"; notice.classList.remove("hidden"); }
    } catch (_) {
      if (notice) { notice.textContent = text; notice.classList.remove("hidden"); }
    }
  });

  document.getElementById("btn-v10-copy-rules-json")?.addEventListener("click", async () => {
    const base = (ui.sentinel?.results || []).map(({ id, name, category, metric, operator, threshold, unit, enabled, note, source_url }) => ({
      id, name, category, metric, operator, threshold, unit, enabled, note, source_url,
    }));
    const merged = [...base, ...ui.localRules];
    const jsonText = JSON.stringify({ schema_version: 1, rules: merged }, null, 2);
    const notice = document.getElementById("v10-sent-notice");
    try {
      await navigator.clipboard.writeText(jsonText);
      if (notice) { notice.textContent = `已复制合并后的 ${merged.length} 条规则 JSON，可直接粘贴至仓库 config/sentinel_rules.json 开启云端 Webhook 推送。`; notice.classList.remove("hidden"); }
    } catch (_) {
      if (notice) { notice.textContent = "请检查浏览器剪贴板权限。"; notice.classList.remove("hidden"); }
    }
  });

  // V19.3 Book Lens -> 1-click bring into V18 3-Seat IC Committee Debate
  document.getElementById("sec-v19-book-lenses")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bl-debate]");
    if (!btn || !ui.bookReport) return;
    const lens = (ui.bookReport.lenses || []).find((l) => l.id === btn.dataset.blDebate);
    if (!lens) return;
    const inp = document.getElementById("v10-copilot-input");
    if (inp) inp.value = lens.debatePrompt;
    ui.mode = "ic_debate";
    document.querySelectorAll("[data-v10-mode]").forEach((b) => b.classList.toggle("active", b.dataset.v10Mode === "ic_debate"));
    renderCurrentModeOutput();
    openSection("sec-v10-copilot");
  });

  // Copilot mode switchers
  document.querySelectorAll("[data-v10-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.mode = btn.dataset.v10Mode;
      document.querySelectorAll("[data-v10-mode]").forEach((b) => b.classList.toggle("active", b.dataset.v10Mode === ui.mode));
      renderCurrentModeOutput();
    });
  });

  document.getElementById("v10-copilot-include-wealth")?.addEventListener("change", (e) => {
    ui.includeWealth = Boolean(e.target.checked);
    if (!ui.customByokRendered) renderCurrentModeOutput();
    else refreshCopilotContext();
  });

  document.getElementById("btn-v10-run-builtin")?.addEventListener("click", () => {
    renderCurrentModeOutput();
  });

  document.getElementById("btn-v10-copy-prompt")?.addEventListener("click", async () => {
    const packet = refreshCopilotContext();
    const input = document.getElementById("v10-copilot-input")?.value || "";
    const { fullCopyPrompt } = buildCopilotPrompt(ui.mode, packet, input);
    const msg = document.getElementById("v10-copilot-msg");
    try {
      await navigator.clipboard.writeText(fullCopyPrompt);
      if (msg) {
        msg.textContent = `已复制问题和 ${packet.facts.length} 项数据。`;
        msg.classList.remove("hidden");
      }
    } catch (_) {
      if (msg) { msg.textContent = "剪贴板写入失败，请手动允许权限。"; msg.classList.remove("hidden"); }
    }
  });

  // Optional BYOK / Ollama provider defaults & invocation
  document.getElementById("v10-byok-provider")?.addEventListener("change", (e) => {
    const p = e.target.value;
    const baseEl = document.getElementById("v10-byok-base");
    const mdlEl = document.getElementById("v10-byok-model");
    if (p === "gemini") {
      if (baseEl) baseEl.value = "https://generativelanguage.googleapis.com";
      if (mdlEl) mdlEl.value = "gemini-2.5-flash";
    } else if (p === "openai_compat") {
      if (baseEl) baseEl.value = "https://api.deepseek.com/v1";
      if (mdlEl) mdlEl.value = "deepseek-chat";
    } else if (p === "ollama") {
      if (baseEl) baseEl.value = "http://127.0.0.1:11434";
      if (mdlEl) mdlEl.value = "qwen2.5:7b";
    }
  });

  document.getElementById("btn-v10-run-byok")?.addEventListener("click", async () => {
    const msg = document.getElementById("v10-copilot-msg");
    const btn = document.getElementById("btn-v10-run-byok");
    try {
      if (btn) btn.disabled = true;
      if (msg) { msg.textContent = "正在等待模型回答…"; msg.classList.remove("hidden"); }
      const packet = refreshCopilotContext();
      const input = document.getElementById("v10-copilot-input")?.value || "";
      const { systemPrompt, userPrompt } = buildCopilotPrompt(ui.mode, packet, input);
      const res = await callByokProvider({
        provider: document.getElementById("v10-byok-provider")?.value || "gemini",
        apiKey: document.getElementById("v10-byok-key")?.value || "",
        baseUrl: document.getElementById("v10-byok-base")?.value || "",
        model: document.getElementById("v10-byok-model")?.value || "",
        systemPrompt,
        userPrompt,
      });
      ui.customByokRendered = true;
      renderCopilotOutput(res.text, `${res.provider} (${res.model})`, null, packet);
      if (msg) { msg.textContent = "回答已生成。可在下方核对数据来源。"; msg.classList.remove("hidden"); }
    } catch (err) {
      if (msg) { msg.textContent = err?.message || "自定义模型调用失败"; msg.classList.remove("hidden"); }
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  let loadSeq = 0;

  async function activate(force = false) {
    if (ui.loading) return;
    if (ui.loaded && !force) {
      renderAll();
      return;
    }
    ui.loading = true;
    const seq = ++loadSeq;
    try {
      const [macro, positioning, sentinel, briefs, institutions] = await Promise.all([
        loadMacroData().catch(() => null),
        loadPositioningData().catch(() => null),
        loadSentinelData().catch(() => null),
        loadBriefsIndex().catch(() => null),
        loadInstitutionsData().catch(() => null),
      ]);
      if (seq !== loadSeq) return;
      ui.macro = macro;
      ui.positioning = positioning;
      ui.sentinel = sentinel;
      ui.briefs = briefs;
      ui.institutions = institutions;
      ui.loaded = true;
      renderAll();
    } finally {
      if (seq === loadSeq) ui.loading = false;
    }
  }

  function reset() {
    loadSeq += 1;
    ui.loading = false;
    ui.loaded = false;
    ui.macro = null;
    ui.positioning = null;
    ui.institutions = null;
    ui.sentinel = null;
    ui.briefs = null;
    ui.bookReport = null;
  }

  return { activate, reset, redrawTheme: () => ui.loaded && renderAll() };
}
