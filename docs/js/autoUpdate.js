// A public batch is probed separately from intraday quotes. Never send a local fund or a search term.
export function startUpdates({latest,refresh}){
  if(!location.protocol.startsWith("http"))return;
  const btn=document.getElementById("btn-refresh");
  const period=180000;
  let expected=null,running=false,waiting=false,timer,release=false,lastRelease=Date.now(),lastCheck=0;
  let touched=false;
  const hidden=()=>document.hidden||!navigator.onLine;
  const editing=()=>!!document.querySelector('dialog[open],#cmd-modal:not(.hidden),.tab-panel.active .fund-page:not(.off-topic) [data-unsaved]')||
    document.activeElement?.matches("input,select,textarea,[contenteditable=true]");
  function mark(mode,label){
    if(!btn)return;
    btn.dataset.sync=mode;
    btn.title=label;
    btn.setAttribute("aria-label",label);
  }
  function arm(delay=period){
    clearTimeout(timer);
    if(!hidden())timer=setTimeout(check,delay);
  }
  function canApply(){return !hidden()&&!editing();}
  function defer(){
    waiting=true;
    mark("pending","有新数据，完成当前操作后自动更新");
    arm(10000);
  }
  async function check(){
    if(hidden()||running)return;
    running=true;
    let failed=false;
    try{
      if(release&&!touched&&canApply()){
        location.reload();
        return;
      }
      if(waiting&&!canApply())return defer();
      if(!waiting||Date.now()-lastCheck>=period){
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),10000);
        try{
          const res=await fetch("./data/sentinel.json?t="+Date.now(),{cache:"no-store",signal:controller.signal});
          if(!res.ok)throw Error("batch");
          const id=(await res.json())?.batch_id;
          if(!id||typeof id!=="string")throw Error("invalid");
          expected=id;
          waiting=id!==latest();
          lastCheck=Date.now();
        }finally{clearTimeout(timeout);}
      }
      if(waiting){
        if(!canApply())return defer();
        const updated=await refresh(id=>canApply()&&(!id||id===expected));
        if(!updated||expected&&latest()!==expected){
          if(!canApply())return defer();
          throw Error("retry");
        }
        waiting=false;
      }
      mark("ready","已检查公开数据 · 每 3 分钟自动检查 · 点击立即刷新");
    }catch{
      failed=true;
      waiting=false;expected=null;
      mark("retry","暂时无法同步，保留现有数据，稍后自动重试");
    }finally{
      running=false;
      if(!waiting||failed)arm(failed?60000:period);
    }
    if(Date.now()-lastRelease>=900000&&navigator.serviceWorker){
      lastRelease=Date.now();
      navigator.serviceWorker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
    }
  }
  function resume(){
    if(hidden()){clearTimeout(timer);return;}
    arm(waiting?250:Math.max(0,Math.min(period,period-(Date.now()-lastCheck))));
  }
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("pageshow",e=>{if(e.persisted)resume();});
  window.addEventListener("online",()=>{lastCheck=0;resume();});
  window.addEventListener("offline",()=>{clearTimeout(timer);mark("retry","网络断开，重连后自动同步");});
  document.addEventListener("input",e=>{
    const el=e.target;
    if(el.matches("input,select,textarea"))touched=true;
    // The allocation and cash-flow pages retain their DOM. These other editors would be repainted.
    if(el.closest("#fund-list [data-discovery]")&&!el.closest("dialog")&&
       el.matches("input[type=number],input[type=range]"))el.dataset.unsaved="1";
  });
  document.addEventListener("close",()=>{if(waiting||release)resume();},true);
  window.addEventListener("hashchange",()=>{
    document.querySelectorAll(".fund-page [data-unsaved]").forEach(el=>delete el.dataset.unsaved);
    if(waiting)resume();
  });
  // The first install also fires controllerchange. Only a replacement may refresh the shell.
  if(navigator.serviceWorker){
    let controlled=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange",()=>{
      if(controlled){
        release=true;
        if(!touched&&canApply())arm(1000);
        else mark("pending","有新版，保留当前编辑，下次打开时生效");
      }
      controlled=true;
    });
  }
  lastCheck=Date.now();
  mark("ready","每 3 分钟自动检查公开数据 · 点击立即刷新");
  arm();
}
