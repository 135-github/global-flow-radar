/**
 * Global Flow Radar V19.2 — Authoritative Policy Minutes & 2027 Direction Compass View
 * Lazy-loaded inside #/tab/macro (zero first-paint JS bloat).
 * Combines official policy marginal-diff tracking with live high-frequency objective realization checks
 * and a localStorage-backed meeting note logger for user updates.
 */

import { loadMacroData, loadPolicyCompassData, loadPositioningData } from "../data.js";
import { escHtml } from "../format.js";
import {
  buildPolicyDiffHtml,
  buildPolicyMatrixSvg,
  buildPolicyTracksHtml,
  evaluatePolicyCompass,
  loadUserPolicyEvents,
  sanitizeUserPolicyEvent,
  saveUserPolicyEvents,
} from "../policyCompass.js";

export function initPolicyCompassView(deps = {}) {
  const host = document.getElementById("sec-v19-policy-compass");
  if (!host) return { activate() {}, redrawTheme() {}, reset() {} };

  let doc = null;
  let macro = null;
  let positioning = null;
  let userEvents = loadUserPolicyEvents();
  let selectedTrackId = null;
  let regionFilter = "ALL";
  let onlySelectedTrack = false;
  let loaded = false;
  let loadSeq = 0;
  let lastEval = null;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg, isWarn = false) {
    const el = $("v19-pc-toast");
    if (!el) return;
    el.textContent = msg;
    el.className = `v9-alert-banner ${isWarn ? "v9-alert-warn" : "v9-alert-ok"}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
  }

  function render() {
    if (!doc) return;
    const latest = deps.getLatest?.() || null;
    const catalog = deps.getCatalog?.() || null;
    lastEval = evaluatePolicyCompass({
      doc,
      userEvents,
      latest,
      macro,
      positioning,
      catalog,
    });

    const { summary, tracks, events, officialPortals } = lastEval;
    if (!selectedTrackId || !tracks.some((t) => t.id === selectedTrackId)) {
      selectedTrackId = tracks[0]?.id || null;
    }

    const badge = $("v19-pc-badge");
    if (badge) {
      badge.textContent = `${summary.totalTracks} 大主线 · ${summary.totalEvents} 份纪要${summary.userEventCount ? ` (+${summary.userEventCount}本地)` : ""}`;
      badge.className = "badge badge-ok";
    }

    const sumEl = $("v19-pc-summary");
    if (sumEl) {
      sumEl.innerHTML = `
        <div class="v9-kpi-box">
          <span class="muted">政策 + 实证共振主线</span>
          <strong class="val-up">${summary.resonanceCount} / ${summary.totalTracks} 条</strong>
          <span class="muted">表述偏暖且高频资金/数据已验证</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">政策先行 · 待数据兑现</span>
          <strong>${summary.policyAheadCount} 条</strong>
          <span class="muted">政策暖风领先基本面，谨防预期差</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">当前综合实证领先</span>
          <strong>${escHtml(summary.topTrack?.short_name || "—")} (${summary.topTrack?.compositeScore ?? "—"})</strong>
          <span class="muted">${escHtml(summary.topTrack?.alignment?.label || "—")}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">客观权重防漂移公式</span>
          <strong>40% 政策 · 60% 实证</strong>
          <span class="muted">实盘高频数据权重高于口头定调</span>
        </div>`;
    }

    const portalsEl = $("v19-pc-portals");
    if (portalsEl && officialPortals.length) {
      portalsEl.innerHTML =
        `<span class="muted" style="font-size:11.5px">权威一手公报官网核验：</span>` +
        officialPortals
          .map(
            (p) =>
              `<a class="ext-link-btn ext-link-auth" href="${escHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escHtml(p.name)} &#8599;</a>`
          )
          .join("");
    }

    const matrixEl = $("v19-pc-matrix");
    if (matrixEl) {
      matrixEl.innerHTML = buildPolicyMatrixSvg(tracks, selectedTrackId);
    }

    const activeTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0] || null;
    const focusEl = $("v19-pc-focus");
    if (focusEl && activeTrack) {
      focusEl.innerHTML = `
        <div class="v19-pc-focus-head">
          <div>
            <span class="v19-rv-eyebrow">选中主线深度对照</span>
            <h4>${escHtml(activeTrack.name)}</h4>
          </div>
          <span class="badge ${activeTrack.alignment.badgeCls}">${escHtml(activeTrack.alignment.label)}</span>
        </div>
        <p class="v19-pc-focus-note">${escHtml(activeTrack.alignment.note)}</p>
        <div class="v19-pc-focus-metrics">
          <span>权威政策边际：<strong>${activeTrack.policyScore}/100</strong></span>
          <span>高频实盘兑现：<strong>${activeTrack.realizationScore}/100</strong></span>
          <span>综合景气：<strong>${activeTrack.compositeScore}/100</strong></span>
          <span>关联纪要：<strong>${activeTrack.linkedEvents.length} 份</strong></span>
        </div>
        <p class="v19-pc-focus-sub"><strong>核心逻辑：</strong>${escHtml(activeTrack.policy_logic)}</p>
        <p class="v19-pc-focus-sub"><strong>预期差警示：</strong>${escHtml(activeTrack.risk_watch)}</p>
        <div class="v19-pc-focus-links">
          ${(activeTrack.symbolSnapshots || [])
            .map(
              (s) =>
                `<a class="ctrl-btn btn-xs" href="#/symbol/${encodeURIComponent(s.id)}">${escHtml(s.id)} ${escHtml(s.name)} K线 &rarr;</a>`
            )
            .join("")}
        </div>`;
    }

    const tracksEl = $("v19-pc-tracks");
    if (tracksEl) {
      tracksEl.innerHTML = buildPolicyTracksHtml(tracks, selectedTrackId);
    }

    const trackNameMap = Object.fromEntries(tracks.map((t) => [t.id, t.short_name || t.name]));
    const diffEl = $("v19-pc-diff-list");
    if (diffEl) {
      diffEl.innerHTML = buildPolicyDiffHtml(events, {
        region: regionFilter,
        trackId: onlySelectedTrack ? selectedTrackId : null,
        trackNameMap,
      });
    }

    const filterBtn = $("btn-v19-pc-only-track");
    if (filterBtn) {
      filterBtn.classList.toggle("active", onlySelectedTrack);
      filterBtn.textContent = onlySelectedTrack
        ? `仅看「${activeTrack?.short_name || "当前"}」`
        : "筛选当前选中主线";
    }

    const clearBtn = $("btn-v19-pc-clear-notes");
    if (clearBtn) clearBtn.classList.toggle("hidden", !userEvents.length);

    // Populate track checkboxes in the local note drawer once
    const ckHost = $("v19-pc-form-tracks");
    if (ckHost && !ckHost.childElementCount && tracks.length) {
      ckHost.innerHTML = tracks
        .map(
          (t) =>
            `<label class="v19-pc-ck-opt"><input type="checkbox" name="pc_tracks" value="${escHtml(t.id)}" /> <span>${escHtml(t.short_name || t.name)}</span></label>`
        )
        .join("");
    }
  }

  async function activate() {
    if (loaded && doc) {
      render();
      return;
    }
    const seq = ++loadSeq;
    const [pDoc, mData, posData] = await Promise.all([
      loadPolicyCompassData().catch(() => null),
      loadMacroData().catch(() => null),
      loadPositioningData().catch(() => null),
    ]);
    if (seq !== loadSeq) return;
    if (!pDoc) {
      const badge = $("v19-pc-badge");
      if (badge) {
        badge.textContent = "政策基线暂缺";
        badge.className = "badge badge-warn";
      }
      return;
    }
    doc = pDoc;
    macro = mData;
    positioning = posData;
    loaded = true;
    render();
  }

  host.addEventListener("click", (e) => {
    const trackNode = e.target.closest("[data-pc-track]");
    if (trackNode && !e.target.closest("a")) {
      selectedTrackId = trackNode.dataset.pcTrack;
      render();
      return;
    }

    const regBtn = e.target.closest("[data-pc-region]");
    if (regBtn) {
      regionFilter = regBtn.dataset.pcRegion || "ALL";
      host.querySelectorAll("[data-pc-region]").forEach((b) => b.classList.toggle("active", b === regBtn));
      render();
      return;
    }

    if (e.target.closest("#btn-v19-pc-only-track")) {
      onlySelectedTrack = !onlySelectedTrack;
      render();
      return;
    }

    if (e.target.closest("#btn-v19-pc-toggle-form")) {
      const wrap = $("v19-pc-form-wrap");
      if (wrap) {
        wrap.classList.toggle("hidden");
        const dateIn = $("v19-pc-in-date");
        if (dateIn && !dateIn.value) dateIn.value = new Date().toISOString().slice(0, 10);
      }
      return;
    }

    const delBtn = e.target.closest("[data-pc-del]");
    if (delBtn) {
      const id = delBtn.dataset.pcDel;
      userEvents = saveUserPolicyEvents(userEvents.filter((x) => x.id !== id));
      render();
      showToast("已删除本地补充的政策纪要记录并重新计算主线评分。");
      return;
    }

    if (e.target.closest("#btn-v19-pc-clear-notes")) {
      userEvents = saveUserPolicyEvents([]);
      render();
      showToast("已清空全部本地补充记录，恢复至权威内置基线。");
      return;
    }

    if (e.target.closest("#btn-v19-pc-export")) {
      if (!lastEval) return;
      const payload = {
        exported_at: new Date().toISOString(),
        horizon: lastEval.horizon,
        tracks_summary: lastEval.tracks.map((t) => ({
          id: t.id,
          name: t.name,
          policyScore: t.policyScore,
          realizationScore: t.realizationScore,
          compositeScore: t.compositeScore,
          alignment: t.alignment.label,
        })),
        events: lastEval.events,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `policy-compass-2027-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("已导出 2027 政策罗盘与纪要对照 JSON 快照。");
    }
  });

  $("v19-pc-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const checkedTracks = Array.from(form.querySelectorAll('input[name="pc_tracks"]:checked')).map((el) => el.value);
    const sigRaw = String($("v19-pc-in-signals")?.value || "");
    const signals = sigRaw
      .split(/[,，、;；]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const entry = sanitizeUserPolicyEvent({
      date: $("v19-pc-in-date")?.value,
      institution: $("v19-pc-in-inst")?.value,
      meeting: $("v19-pc-in-meeting")?.value,
      region: $("v19-pc-in-region")?.value,
      marginal_shift: $("v19-pc-in-shift")?.value,
      prev_stance: $("v19-pc-in-prev")?.value,
      curr_stance: $("v19-pc-in-curr")?.value,
      official_url: $("v19-pc-in-url")?.value,
      key_signals: signals,
      tracks: checkedTracks.length ? checkedTracks : [selectedTrackId || "cn_demand"],
    });
    if (!entry) {
      showToast("请填写会议名称与最新边际定调内容后再保存。", true);
      return;
    }
    userEvents = saveUserPolicyEvents([entry, ...userEvents]);
    form.reset();
    $("v19-pc-form-wrap")?.classList.add("hidden");
    render();
    showToast(`已保存本地政策纪要「${entry.meeting}」，四象限与主线景气分已实时重算。`);
  });

  return {
    activate,
    redrawTheme() {
      if (loaded && doc) render();
    },
    reset() {
      loadSeq += 1;
      loaded = false;
      macro = null;
      positioning = null;
      lastEval = null;
    },
  };
}
