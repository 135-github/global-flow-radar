import { escHtml as h } from "./format.js";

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
  more.classList.toggle("current", !["overview","company","etf","calc","detail","explorer"].includes(tab));
  const big = $("trend");
  if (big?.classList.contains("wide-trend") && tab !== "overview") $("expand-trend").click();
}

export function initWorkspace(refreshTicker) {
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
  const mobile = flag => {
    more.closest("nav").classList.toggle("expanded",flag);
    if (flag) more.closest("nav").querySelector(".mnav-btn:nth-child(5)").focus({preventScroll:true});
    more.setAttribute("aria-expanded",String(flag));
  };
  more.onclick = () => mobile(more.getAttribute("aria-expanded") !== "true");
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
    if (more.getAttribute("aria-expanded") === "true" && !node.closest("#more-tabs")) {
      if (node.closest(".phone-tabs")) more.focus({preventScroll:true});
      mobile(false);
    }
    if (!node.closest("[data-pop]") && (!node.closest(".popover") || node.closest("a, .v5-open-watch, #btn-alert-retry"))) close();

  });
  document.addEventListener("keydown",event=>{
    if (event.key !== "Escape") return;
    if (opened) { opened.focus(); close(); }
    if (more.getAttribute("aria-expanded") === "true") more.focus();
    mobile(false);
  });
  window.addEventListener("hashchange",()=>{
    close();
    if ($("all-sections")?.open) $("all-sections").close();
    if (more.getAttribute("aria-expanded")==="true") mobile(false);
  });
}
