import { previewMarket, selectedMarket } from "./markets.js";
import { escHtml as h, fmtSigned, fmtNum, valClass } from "./format.js";
import { briefHTML, heatHTML, rotationHTML, flowPreview, flowSpans, label, marketPulse } from "./marketDesk.js";
import { exportJson } from "./exporter.js";
import { coverageHTML } from "./dailyChanges.js";
import { renderSparklineSvg } from "./chartUtils.js";

const storageKey = "gfr_watch_groups_v5";
const $ = id=>document.getElementById(id);
const unique = ids=>[...new Set(ids)];
const nameOK = name=>typeof name==="string" && name.trim().length>0 && name.trim().length<=12;
export function parseGroups(obj, known) {
  const groups = Array.isArray(obj) ? [{name:"导入自选",ids:obj}] : obj?.groups;
  if(!Array.isArray(groups) || !groups.length || groups.length>30) throw Error("请使用导出的自选 JSON 文件，最多 30 组");
  const result=[];
  for (const group of groups) {
    if(!nameOK(group?.name) || !Array.isArray(group.ids) || group.ids.length>500 ||
       !group.ids.every(id=>typeof id==="string" && /^[a-zA-Z0-9_-]{1,32}$/.test(id))) throw Error("分组名称或代码无效");
    const name=group.name.trim();
    const ids=unique(group.ids.filter(id=>!known||known.has(id)));
    if(result.some(g=>g.name===name)) throw Error("文件中存在重复分组");
    result.push({name, ids});
  }
  return result;
}

export function mergeGroups(base, incoming) {
  const groups=base.map(g=>({...g,ids:g.ids.slice()}));
  for(const g of incoming) {
    const match=groups.find(x=>x.name===g.name);
    if(match) match.ids=unique([...match.ids,...g.ids]);
    else groups.push({name:g.name,ids:g.ids.slice()});
  }
  return parseGroups({groups});
}

export function moveId(ids,id,step) {
  const i=ids.indexOf(id), to=i+step;
  const result=ids.slice();
  if(i>=0 && to>=0 && to<ids.length) [result[i],result[to]]=[result[to],result[i]];
  return result;
}

export function createDesk(state,sync,quote) {
  let groups=[{name:"我的自选",ids:unique(state.watchlist)}], current=0;
  try {
    const data=JSON.parse(localStorage.getItem(storageKey));
    if(data) {
      groups=parseGroups(data);
      if(Number.isInteger(data.current)&&groups[data.current]) current=data.current;
    }
  } catch (_) { /* Older flat watchlist remains available. */ }
  const group=()=>groups[current];
  state.watchlist=group().ids;
  let period="1", scope="world", windowKey="5", sector="", rank="in", sort="manual";
  const manager=$("v5-manager"), query=$("v5-find"), nameInput=$("v5-group-name"), notice=$("v5-notice");
  const doneBtn=$("v5-done"), fileInput=$("v5-file");
  const panels=["v5-heat","v5-watch","v5-rotation"].map(id=>[id,$(id)]);
  if(!manager||!query||!nameInput||!notice||!doneBtn||!fileInput||panels.some(([,el])=>!el)) {
    return { toggle() {}, quotes() {}, heat() {}, showCoverage() {}, setFlow() {}, render() {}, legacyShell: true };
  }
  function switcher() {
    return `<select data-group-select aria-label="当前自选组">${groups.map((g,i)=>`<option value="${i}" ${i===current?"selected":""}>${h(g.name)} · ${g.ids.length}</option>`).join("")}</select>`;
  }
  function heat() {
    const el=$("v5-heat");
    if(el && state.latest?.dashboard) el.innerHTML=heatHTML(state.latest,scope,period,group().ids);
  }
  function flow() {
    const el=$("v5-rotation");
    if(el && state.latest?.dashboard) el.innerHTML=rotationHTML(state.latest,windowKey,sector,rank);
  }
  let lastSnapshot, lastWatchRows, lastWatchSignature;
  function quotes() {
    if(!state.latest) return;
    const host=$("v5-watch");
    if(!host) return;
    const items=group().ids.map(id=>state.catalog.get(id)).filter(Boolean).map(x=>{
      const rt=quote(x,state.rtQuotes);
      const delay=rt?[rt.delayLabel||"盘中",rt.quoteTime?.slice(11,16)].filter(Boolean).join(" "):
        (x.data_source?.includes("缓存")?"缓存 ":"")+(x.as_of?.slice(5)||"—");
      return {...x,px:rt?.price??x.price,chg:rt?.changePct??x.change_pct,delay};
    });
    if(sort!=="manual") items.sort((a,b)=>{
      const aValid=Number.isFinite(a.chg), bValid=Number.isFinite(b.chg);
      if(!aValid || !bValid) return Number(bValid)-Number(aValid);
      return sort==="up"?b.chg-a.chg:a.chg-b.chg;
    });
    const old=$("v5-watch-rows")?.scrollTop || 0;
    const focusRow=document.activeElement && host.contains(document.activeElement) && document.activeElement.dataset.preview;
    const focusLink=document.activeElement && host.contains(document.activeElement) && document.activeElement.getAttribute("href");
    if(!host.querySelector("#v5-watch-rows")) {
      host.innerHTML=`<div class="v5-title"><h2>我的自选</h2><div id="v5-watch-switch"></div><button type="button" aria-label="添加标的与管理分组" title="添加标的与管理分组" data-edit>＋</button></div>
        <div class="watch-head"><span>标的</span><span>近 20 日</span><button type="button" title="点击切换排序方式" data-sort-watch></button></div>
        <div id="v5-watch-rows"></div>`;
    }
    const selector=$("v5-watch-switch");
    if(selector.dataset.token!==JSON.stringify([groups,current])) {
      selector.innerHTML=switcher();
      selector.dataset.token=JSON.stringify([groups,current]);
    }
    host.querySelector("[data-sort-watch]").textContent=({manual:"涨跌幅 ⇅",up:"涨幅优先 ↓",down:"跌幅优先 ↑"})[sort];
    const rows=$("v5-watch-rows");
    const signature=JSON.stringify([selectedMarket(),items.map(x=>[x.id,x.px,x.chg,x.delay])]);
    if(rows===lastWatchRows && state.latest===lastSnapshot && lastWatchSignature===signature)return;
    lastWatchRows=rows;
    lastSnapshot=state.latest;
    lastWatchSignature=signature;
    rows.innerHTML=items.map(x=>`<div class="v5-watch-row">
      <a href="#/symbol/${encodeURIComponent(x.id)}">
      <span title="${h(label(x))}">${h(label(x))}<small>${h(x.id)} · ${h(x.delay)}</small></span>
      </a><button type="button" data-preview="${h(x.id)}" aria-pressed="${selectedMarket()===x.id}" title="在主图查看 ${h(label(x))}" aria-label="在主图查看 ${h(label(x))}">${renderSparklineSvg(x.sparkline,x.chg)}</button>
      <a href="#/symbol/${encodeURIComponent(x.id)}" aria-label="${h(label(x))} 详情"><span>${fmtNum(x.px,x.px<20?3:2)}<strong class="${valClass(x.chg)}">${fmtSigned(x.chg,2,"%")}</strong></span>
    </a></div>`).join("") || '<button type="button" class="v5-empty" data-edit>添加第一个关注标的 →</button>';
    if (old) rows.scrollTop=old;
    if (focusRow) [...rows.querySelectorAll("[data-preview]")].find(b=>b.dataset.preview===focusRow)?.focus({preventScroll:true});
    if (focusLink) [...rows.querySelectorAll("a")].find(a=>a.getAttribute("href")===focusLink)?.focus({preventScroll:true});
  }
  function candidates() {
    const q=query.value.trim().toLowerCase();
    const selected=group().ids;
    const list=unique([...selected,...state.catalog.keys()]).map(id=>state.catalog.get(id)||{id,name:id+"（暂无行情）"})
      .filter(x=>[x.id,label(x),x.name,x.index_tracked,x.tracked_index].join(" ").toLowerCase().includes(q));
    const container=$("v5-candidates");
    const scroll=container.scrollTop;
    container.innerHTML=list.map(x=>{
      const i=selected.indexOf(x.id);
      const button=(action,text,title,off=false)=>`<button type="button" data-id="${h(x.id)}" data-op="${action}" aria-label="${title} ${h(label(x))}" ${off?"disabled":""}>${text}</button>`;
      return `<div class="v5-pick"><span>${h(label(x))}<small>${h(x.id)} · ${h(x.category||x.region||"")}</small></span>
        ${i<0 ? button("toggle","＋ 添加","添加") : button("before","↑","上移",i===0)+button("after","↓","下移",i===selected.length-1)+button("toggle","移出","移出")}</div>`;
    }).join("")||'<p class="v5-sub">当前数据池没有匹配的代码或名称。</p>';
    container.scrollTop=scroll;
  }
  function updateManager() {
    $("v5-groups").innerHTML=switcher();
    nameInput.value=group().name;
    manager.querySelector('[data-manage="delete"]').disabled=groups.length===1;
    candidates();
  }
  function commit(msg="") {
    let persisted=true;
    try { localStorage.setItem(storageKey,JSON.stringify({groups,current})); } catch (_) { persisted=false; }
    sync(group().ids);
    if ($("v5-heat")?.firstElementChild) heat();
    quotes();
    if(manager.open) updateManager();
    notice.textContent=persisted ? msg||"已保存到本机" : "浏览器存储不可用，请导出分组备份";
  }
  function toggle(id) {
    if(!state.catalog.has(id)&&!group().ids.includes(id)) return;
    const selected=group().ids;
    group().ids=selected.includes(id)?selected.filter(x=>x!==id):[id,...selected];
    commit();
  }
  function edit() {
    if(!state.latest) return;
    query.value="";
    notice.textContent="搜索后点添加。用上下箭头调整组内顺序。";
    updateManager();
    if(!manager.open) manager.showModal();
    query.focus();
  }
  document.querySelectorAll(".v5-open-watch").forEach(b=>b.addEventListener("click",edit));
  doneBtn.onclick=()=>manager.close();
  query.oninput=()=>{candidates();const c=$("v5-candidates");if(c)c.scrollTop=0;};
  fileInput.onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try {
      if(file.size>256000) throw Error("文件过大，请选择自选列表 JSON");
      const raw=parseGroups(JSON.parse((await file.text()).replace(/^\uFEFF/,"")));
      const filtered=parseGroups({groups:raw},state.catalog);
      const skipped=raw.reduce((sum,g,i)=>sum+g.ids.length-filtered[i].ids.length,0);
      groups=mergeGroups(groups,filtered);
      current=groups.findIndex(g=>g.name===filtered[0].name);
      query.value="";
      commit(`已合并 ${filtered.length} 组，跳过 ${skipped} 个未知代码`);
    } catch(err) { notice.textContent=`导入失败，原分组未变。${err.message}`; }
    e.target.value="";
  };
  document.addEventListener("change",e=>{
    if(e.target.matches("[data-group-select]")) {
      current=Number(e.target.value);
      query.value=""; sort="manual"; commit();
    }
  });
  manager.addEventListener("click",e=>{
    const b=e.target.closest("button");
    if(!b) return;
    const {manage,op,id}=b.dataset;
    if(op==="toggle") return toggle(id);
    if(op==="before"||op==="after") {
      group().ids=moveId(group().ids,id,op==="before"?-1:1);
      sort="manual"; commit(); return;
    }
    if(manage==="export") return exportJson("radar-watchlist.json",{version:1,groups});
    if(manage==="import") return $("v5-file").click();
    if(manage==="delete"&&groups.length>1) {
      if(!window.confirm(`删除分组“${group().name}”及组内 ${group().ids.length} 条自选？其他分组不受影响。`)) return;
      groups.splice(current,1); current=0; query.value=""; commit(); return;
    }
    if(manage==="new"||manage==="rename") {
      const name=nameInput.value.trim();
      if(!nameOK(name)||groups.some(g=>g.name===name)) {notice.textContent="请输入新的、不重复的分组名称";nameInput.select();return;}
      if(manage==="new") {
        if(groups.length>=30) {notice.textContent="最多 30 个分组";return;}
        current=groups.push({name,ids:[]})-1;query.value="";
      } else group().name=name;
      commit();
    }
  });
  for(const [id,panel] of panels) panel.addEventListener("click",e=>{
    const b=e.target.closest("button");
    if(!b) return;
    const a=b.dataset;
    if("edit" in a) return edit();
    if(a.preview) return previewMarket(a.preview);
    if("fav" in a) {
      toggle(a.fav);
      if(e.detail===0) Array.from($(id).querySelectorAll("[data-fav]")).find(x=>x.dataset.fav===a.fav)?.focus({preventScroll:true});
      return;
    }
    if("sortWatch" in a) {sort=({manual:"up",up:"down",down:"manual"})[sort];quotes();return;}
    if(a.span||a.scope) {period=a.span||period;scope=a.scope||scope;heat();}
    if(a.flow||a.rank||"sector" in a) {
      windowKey=a.flow||windowKey;rank=a.rank||rank;
      if("sector" in a) sector=a.sector===sector?"":a.sector;
      flow();
    }
    if(e.detail===0) {
      const key=["span","scope","flow","rank","sector"].find(k=>k in a);
      if(key) Array.from($(id).querySelectorAll("button")).find(x=>x.dataset[key]===a[key])?.focus({preventScroll:true});
    }
  });
  return {
    toggle, quotes, heat,
    showCoverage() {
      flow();
      const container = $("etf-coverage");
      if (container) {
        const open = container.querySelector("details")?.open;
        container.innerHTML = coverageHTML(state.latest);
        if (open && container.firstElementChild) container.querySelector("details").open = true;
      }
    },
    setFlow(value,filter) {
      if(flowSpans.some(([k])=>k===value)) windowKey=value;
      sector=Object.keys(state.latest?.dashboard?.groups||{}).includes(filter)?filter:"";
      flow();
    },
    render() {
      const data=state.latest;
      if(!data?.dashboard) return;
      const rtPill=$("rt-status-pill");
      if(rtPill && state.isOfflineBundle && globalThis.location?.protocol === "file:") rtPill.textContent="收盘快照";
      const pulse=$("market-pulse");
      if (pulse) pulse.innerHTML=marketPulse(data);
      quotes();
    },
    brief() {
      const data=state.latest;
      if(!data?.dashboard) return;
      const brief=$("v5-brief");
      if(brief) brief.innerHTML=briefHTML(data,state.history?.records);
      const preview=$("v5-flow-preview");
      if(preview) preview.innerHTML=flowPreview(data);
    }
  };
}
