import { findTools, openSection } from "../navigation.js";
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
  const shell = document.querySelector(".terminal-shell");

  let funds,waiting=false,lookupFailed=false,enterQuery=null;
  const navigateTo = ({id,_explore:isExplore,_tool,study,_fund}) => {
    close();
    if (_fund) return funds.revealFund(id);
    if (_tool) return openSection(id,study);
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
    const needle = (q || "").normalize("NFKC").trim().toLowerCase();
    const all = Array.from(catalog.values());
    const exact = catalog.get(needle.toUpperCase());
    // A bare six-digit share code is ambiguous until the public fund directory is ready.
    waiting=!exact&&!funds&&/^\d{6}$/.test(needle);
    if(waiting){
      currentMatches=[];
      selIdx=0;
      results.innerHTML=lookupFailed?
        '<div role="status" style="padding:16px">基金目录暂时无法加载。请关闭搜索后重试，或添加市场后缀查行情。</div>':
        '<div role="status" style="padding:16px">正在核对基金代码…</div>';
      return;
    }
    currentMatches = all
      .filter(
        (x) =>
          !needle ||
          `${x.id} ${x.name} ${x.index_tracked || ""} ${x.tracked_index || ""} ${x.region || ""}`
            .toLowerCase()
            .includes(needle)
      )
      .slice(0, 12);
    if (exact) currentMatches = [exact, ...currentMatches.filter(item => item !== exact)].slice(0, 12);
    const tools = findTools(needle);
    if (/[\u4e00-\u9fff]/.test(needle)) currentMatches.unshift(...tools);
    else currentMatches.push(...tools);
    const shares=needle&&funds?funds.directoryMatches(needle):[];
    if(!exact)currentMatches.unshift(...shares);
    else currentMatches.push(...shares);
    const adhoc = needle ? parseAdhocSymbol(needle) : null;
    const exactInCatalog = adhoc && catalog.has(adhoc.id);
    if (adhoc && !exactInCatalog && !shares.some(f=>f.id===needle)) {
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
            <div class="cmd-item ${i === 0 ? "selected" : ""} ${m._explore ? "cmd-item-explore" : ""}" data-index="${i}">
              <div><strong>${escHtml(m.name)}</strong> <span class="cell-code">${m._tool?"功能":escHtml(m.id)}</span></div>
              <span class="muted">${escHtml(m.region || m.category || "")}</span>
            </div>`
          )
          .join("")
      : `<div class="muted" style="padding:16px;text-align:center">没有找到匹配项。试试基金代码或功能名称，如“账单”。</div>`;
  };

  let opening=0;
  const open = () => {
    const ticket=++opening;
    enterQuery=null;
    lookupFailed=false;
    openerEl = document.activeElement;
    if (shell && !shell.contains(modal)) shell.inert = true;
    modal.classList.remove("hidden");
    if(!funds)import("./fundDesk.js").then(module=>{
      if(ticket!==opening||modal.classList.contains("hidden"))return;
      funds=module;
      if(input.value&&selIdx===0)renderMatches(input.value);
      if(enterQuery===input.value&&currentMatches[0])navigateTo(currentMatches[0]);
      enterQuery=null;
    }).catch(()=>{
      if(ticket!==opening||modal.classList.contains("hidden"))return;
      lookupFailed=true;enterQuery=null;
      if(waiting)renderMatches(input.value);
    });
    input.value = "";
    renderMatches("");
    input.focus();
  };

  const close = () => {
    opening++;
    enterQuery=null;
    modal.classList.add("hidden");
    if (shell && !shell.contains(modal)) shell.inert = false;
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
    navigateTo(currentMatches[Number(row.dataset.index)]);
  });

  document.getElementById("btn-open-cmd")?.addEventListener("click", open);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  input.addEventListener("input", () => {enterQuery=null;renderMatches(input.value);});
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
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
    } else if (e.key === "Enter" && waiting) {
      e.preventDefault();
      if(!lookupFailed)enterQuery=input.value;
    } else if (e.key === "Enter" && currentMatches[selIdx]) {
      e.preventDefault();
      const target = currentMatches[selIdx];
      navigateTo(target);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (document.getElementById("v5-manager")?.open || document.getElementById("all-sections")?.open ||
        (shell?.inert && modal.classList.contains("hidden"))) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) open();
      else close();
    }
  });

  return { open, close };
}
