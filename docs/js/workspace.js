import { escHtml as h } from "./format.js";

import { openSection, recentTools } from "./navigation.js";

const $ = id => document.getElementById(id);

export function workspaceClock(sessions) {
  const cn = sessions[0];
  if (!$("now-bj") || !cn) return;
  $("now-bj").textContent = cn.dateStr.replaceAll("-", "/") + "　" + cn.localTime + " 北京";
  const list = $("rail-clocks");
  const key = sessions.map(x => x.label).join("|");
  if (key === list.dataset.key) return;
  list.dataset.key = key;
  list.innerHTML = sessions.slice(0, 3).map(s =>
    `<div><i class="session-${h(s.state)}"></i>${h(s.name.split(" ")[0])}<span>${h(s.label)}</span></div>`).join("");
}

export function workspaceMeta(meta, live) {
  const stamp = live || meta.generated_at;
  const sync = $("sync-time");
  if (!sync || !stamp) return;
  const d = new Date(stamp);
  if (!Number.isFinite(+d)) return;
  sync.textContent = (live ? "行情核对 " : "快照更新 ") +
    d.toLocaleString("zh-CN", {timeZone:"Asia/Shanghai",hour12:false, month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
  sync.title = "北京时间 · " + stamp;
}

export function workspaceHeading(tab) {
  const title = $("page-name");
  if (!title) return;
  const progress = $("chapter-progress");
  if (progress) progress.hidden=true;
  title.textContent = $("tab-" + tab)?.title || (tab === "detail" ? "标的详情" : "行情探索");
  document.documentElement.dataset.view = tab;
  const more = $("more-tabs");
  more.classList.toggle("current", (tab==="fund-impact" || !tab.startsWith("fund-")) && !["detail","explorer"].includes(tab));
  const big = $("trend");
  if (big?.classList.contains("wide-trend") && tab !== "overview") $("expand-trend").click();
}

// Wait for a real click so scrolling, chart inspection and keyboard activation stay quiet.
function bindWaterRipples() {
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)");
  const quiet = "input, textarea, select, label, [contenteditable], :disabled, [aria-disabled=true], " +
    "canvas, [role=slider], .chart-canvas-wrap, .nav-slider, #trend-canvas, .simple-svg, " +
    ".fx-plot, .fc-chart, .cr-plot, .vl-plot, .fp-plot";
  const listen = {capture:true, passive:true};
  let press;
  document.addEventListener("pointerdown", e => {
    press = motion.matches && e.isPrimary && e.button === 0 && !e.target.closest(quiet)
      ? {x:e.clientX, y:e.clientY} : null;
  }, listen);
  document.addEventListener("pointercancel", () => { press = null; }, listen);
  document.addEventListener("click", e => {
    const start = press;
    press = null;
    if (!start || !e.detail || e.button !== 0 || !motion.matches ||
        Math.hypot(e.clientX-start.x, e.clientY-start.y) > 6 || window.getSelection()?.isCollapsed === false) return;
    const wave = document.createElement("span");
    wave.className = "water-ripple";
    wave.setAttribute("aria-hidden", "true");
    wave.style.left = e.clientX + "px";
    wave.style.top = e.clientY + "px";
    (e.target.closest("dialog[open]") || document.body).append(wave);
    // A dialog may close or be rebuilt before animationend.
    setTimeout(() => wave.remove(), 700);
  }, listen);
}

export function initWorkspace(refreshTicker) {
  bindWaterRipples();
  const fold = $("fold-rail"), more = $("more-tabs"), sub = $("btn-toggle-subnav");
  if (!fold) return;
  const compact = flag => {
    document.documentElement.classList.toggle("narrow-rail",flag);
    fold.setAttribute("aria-expanded", String(!flag));
  };
  try { compact(localStorage.getItem("radar_rail") === "1"); } catch { compact(false); }
  fold.onclick = () => {
    const flag = !document.documentElement.classList.contains("narrow-rail");
    compact(flag);
    try { localStorage.setItem("radar_rail",flag ? "1" : "0"); } catch {}
  };
  const phone = matchMedia("(max-width:768px)");
  const sheet = $("mobile-sheet"), nav = more.closest("nav"), recent = $("sheet-recent");
  const collapseIndex = () => {
    if (phone.matches && sub.getAttribute("aria-expanded") === "true") sub.click();
  };
  // Reuse the live navigation so its active state, keyboard behavior and handlers stay in sync.
  const mobile = flag => {
    if (flag === nav.classList.contains("expanded")) return;
    nav.classList.toggle("expanded",flag);
    more.setAttribute("aria-expanded",String(flag));
    if (!sheet.showModal) return;
    if (!flag) {
      sheet.close();
      sheet.before(nav);
      more.focus({preventScroll:true});
      return;
    }
    close();
    const items = recentTools();
    recent.hidden = !items.length;
    recent.innerHTML = "<span>最近访问</span>" + items.map(({id,group}) =>
      `<button type="button" data-recent="${h(id)}">${h(group)}</button>`).join("");
    sheet.querySelector(".sheet-bar").after(nav);
    sheet.showModal();
    sheet.scrollTop = 0;
  };
  more.onclick = () => mobile(!nav.classList.contains("expanded"));
  $("sheet-close").onclick = () => mobile(false);
  recent.onclick = event => {
    const id = event.target.closest("button")?.dataset.recent;
    if (id) { mobile(false); openSection(id); }
  };
  sheet.oncancel = event => { event.preventDefault(); mobile(false); };
  sheet.onclick = event => {
    if (event.target===sheet && event.clientY < sheet.getBoundingClientRect().top) mobile(false);
  };
  const grip = sheet.querySelector(".sheet-bar");
  let origin;
  grip.onpointerdown = e => {
    if (e.target.closest("button") || !e.isPrimary) return;
    grip.setPointerCapture(e.pointerId);
    origin = e.clientY;
  };
  grip.onpointerup = e => {
    if (origin != null && e.clientY-origin > 45) mobile(false);
    origin = null;
  };
  grip.onpointercancel = () => { origin = null; };
  phone.addEventListener("change",()=>{ mobile(false); collapseIndex(); });
  const directory = $("directory");
  const pageIndex = () => {
    if (sub.getAttribute("aria-expanded") !== "true") sub.click();
    window.scrollTo({top:0,behavior:"instant"});
    sub.focus({preventScroll:true});
  };
  directory.onclick = async () => {
    if (!$("all-sections")?.showModal) return pageIndex();
    const modal = $("all-sections");
    const loading = document.createElement("button");
    loading.className = "ctrl-btn";
    loading.textContent = "正在打开导航，点此关闭";
    loading.onclick = () => modal.close();
    modal.replaceChildren(loading);
    modal.showModal();
    try {
      const view = await import("./views/sectionFinder.js");
      if (modal.open) view.showFinder(modal,pageIndex);
    } catch {
      if (modal.open) { modal.close(); pageIndex(); }
    }
  };
  const stuck = new IntersectionObserver(([entry])=>{
    directory.classList.toggle("visible", !entry.isIntersecting);
  },{rootMargin:"-62px 0px 0px 0px"});
  stuck.observe(sub);
  let opened;
  function close() {
    if (!opened) return;
    $(opened.dataset.pop).hidden = true;
    opened.setAttribute("aria-expanded","false");
    opened = null;
  }
  document.querySelectorAll("[data-pop]").forEach(el=>{
    el.setAttribute("aria-controls",el.dataset.pop);
    el.onclick = () => {
      const opening = opened !== el;
      close();
      if (opening) {
        opened = el;
        $(el.dataset.pop).hidden = false;
        if (el.dataset.pop === "market-pop") refreshTicker();
        el.setAttribute("aria-expanded","true");
      }
    };
  });
  document.addEventListener("click",event=>{
    const node = event.target;
    if (node.closest(".phone-tabs button, .phone-tabs a")) mobile(false);
    if (!node.closest("#subnav-bar, #btn-toggle-subnav, #all-sections")) collapseIndex();
    if (!node.closest("[data-pop]") && (!node.closest(".popover") || node.closest("a, .v5-open-watch, #btn-alert-retry"))) close();

  });
  document.addEventListener("keydown",event=>{
    if (event.key !== "Escape") return;
    if (opened) { opened.focus(); close(); }
    if (sheet.open) { event.preventDefault(); mobile(false); }
    else if (!document.querySelector("dialog[open]")) collapseIndex();
  });
  window.addEventListener("hashchange",()=>{
    close();
    if ($("all-sections")?.open) $("all-sections").close();
    mobile(false);
    collapseIndex();
  });
}
