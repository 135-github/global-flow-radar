import { loadCachedMarketData, loadMarketData } from "./data.js";
import { mountMarkets } from "./markets.js";

function bindNotice() {
  const modal=document.getElementById("disclaimer-modal");
  const shell=document.querySelector(".terminal-shell");
  if (!modal || !shell) return;
  const key="gfr_v3_disclaimer_ok";
  const show=()=>{
    modal.classList.remove("hidden");
    shell.inert=true;
    modal.querySelector(".modal-box")?.focus({preventScroll:true});
  };
  document.getElementById("btn-show-disclaimer")?.addEventListener("click",show);
  document.getElementById("btn-accept-disclaimer")?.addEventListener("click",()=>{
    modal.classList.add("hidden");
    shell.inert=false;
    try { localStorage.setItem(key,"1"); } catch {}
  });
  try { if (localStorage.getItem(key)==="1") return; } catch {}
  show();
}

// This small entry runs while the remaining controls download. It uses the
// application's batch validator and hands off the very same request and chart.
function start() {
  bindNotice();
  if (!window.__GFR_PREFETCH__ || !document.getElementById("quotes-focus")) return null;
  const onOverview = () => !location.hash || /^#\/tab\/overview(?:\?section=quotes-focus)?$/.test(location.hash);
  if (!onOverview()) return null;
  const warm = loadCachedMarketData();
  const request = warm ? Promise.resolve(warm) : loadMarketData();
  request.then(pack=>{
    if (!pack?.latest || !onOverview() || document.documentElement.dataset.view) return;
    const items = new Map(pack.latest.global_markets.map(x=>[x.id,x]));
    mountMarkets(pack.latest,items,{});
  }).catch(()=>{ /* Normal boot owns retry and offline status. */ });
  return request;
}

let initial = globalThis.window?.document?.getElementById ? start() : null;
export function takeOpening() {
  const request = initial;
  initial = null;
  return request;
}
