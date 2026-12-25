/**
 * Global Flow Radar — Global Command Search Palette (Ctrl+K / Cmd+K)
 * Decoupled vertical UI controller supporting preset catalog search, instant ad-hoc
 * symbol exploration (#/explore/:code), delegated click handling, and keyboard navigation.
 */

import { escHtml } from "../format.js";
import { parseAdhocSymbol } from "../symbol.js";

export function initCommandPalette({ getCatalog } = {}) {
  const modal = document.getElementById("cmd-modal");
  const input = document.getElementById("cmd-input");
  const results = document.getElementById("cmd-results");
  if (!modal || !input || !results) return { open() {}, close() {} };

  let selIdx = 0;
  let currentMatches = [];
  let openerEl = null;

  const navigateTo = (id, isExplore) => {
    close();
    const prefix = isExplore ? "#/explore/" : "#/symbol/";
    window.location.hash = `${prefix}${encodeURIComponent(id)}`;
  };

  const syncSelection = () => {
    const nodes = results.querySelectorAll(".cmd-item");
    nodes.forEach((n, i) => {
      const active = i === selIdx;
      n.classList.toggle("selected", active);
      if (active) n.scrollIntoView?.({ block: "nearest" });
    });
  };

  const renderMatches = (q) => {
    const catalog = getCatalog?.() || new Map();
    const needle = (q || "").trim().toLowerCase();
    const all = Array.from(catalog.values());
    currentMatches = all
      .filter(
        (x) =>
          !needle ||
          `${x.id} ${x.name} ${x.index_tracked || ""} ${x.tracked_index || ""} ${x.region || ""}`
            .toLowerCase()
            .includes(needle)
      )
      .slice(0, 12);
    const adhoc = needle ? parseAdhocSymbol(q) : null;
    const exactInCatalog = adhoc && catalog.has(adhoc.id);
    if (adhoc && !exactInCatalog) {
      currentMatches.push({
        id: adhoc.symbol,
        name: `即时探索：${adhoc.symbol}`,
        region: `${adhoc.region} · 实时行情与官方公告`,
        _explore: true,
      });
    }
    selIdx = 0;
    results.innerHTML = currentMatches.length
      ? currentMatches
          .map(
            (m, i) => `
            <div class="cmd-item ${i === 0 ? "selected" : ""} ${m._explore ? "cmd-item-explore" : ""}" data-cid="${escHtml(m.id)}" data-explore="${m._explore ? "1" : ""}">
              <div><strong>${escHtml(m.name)}</strong> <span class="cell-code">${escHtml(m.id)}</span></div>
              <span class="muted">${escHtml(m.region || m.category || "")}</span>
            </div>`
          )
          .join("")
      : `<div class="muted" style="padding:16px;text-align:center">未找到匹配标的，可直接输入 A股/港股/美股代码（如 NVDA / 00700 / 600519）即时探索</div>`;
  };

  const open = () => {
    openerEl = document.activeElement;
    modal.classList.remove("hidden");
    input.value = "";
    renderMatches("");
    input.focus();
  };

  const close = () => {
    modal.classList.add("hidden");
    if (openerEl && typeof openerEl.focus === "function") {
      try {
        openerEl.focus({ preventScroll: true });
      } catch (_) {}
    }
    openerEl = null;
  };

  results.addEventListener("click", (e) => {
    const row = e.target.closest(".cmd-item");
    if (!row) return;
    navigateTo(row.dataset.cid, row.dataset.explore === "1");
  });

  document.getElementById("btn-open-cmd")?.addEventListener("click", open);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  input.addEventListener("input", () => renderMatches(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      close();
    } else if (e.key === "ArrowDown" && currentMatches.length) {
      e.preventDefault();
      selIdx = (selIdx + 1) % currentMatches.length;
      syncSelection();
    } else if (e.key === "ArrowUp" && currentMatches.length) {
      e.preventDefault();
      selIdx = (selIdx - 1 + currentMatches.length) % currentMatches.length;
      syncSelection();
    } else if (e.key === "Enter" && currentMatches[selIdx]) {
      e.preventDefault();
      const target = currentMatches[selIdx];
      navigateTo(target.id, Boolean(target._explore));
    }
  });

  document.addEventListener("keydown", (e) => {
    if (document.getElementById("v5-manager")?.open || document.querySelector(".terminal-shell[inert]")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) open();
      else close();
    }
  });

  return { open, close };
}
