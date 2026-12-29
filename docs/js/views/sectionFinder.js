import { escHtml as h } from "../format.js";
import { findTools, spaces, studies, openSection, recentSections } from "../navigation.js";

const key = "gfr_favorite_sections";
const scopes = {
  "基金":["funds"],
  "市场":["overview","etf","global","radar"],
  "好公司":["company"],
  "资产":["calc"],
  "宏观":["macro","bonds"],
  "工具":["research","sentinel","method"]
};
const groups = {
  ...spaces,
  overview:[spaces.overview[0],spaces.overview[1].filter(([,id])=>id!=="daily-stock")],
  company:["好公司研究库", [["长期严选","daily-stock"],...Object.entries(studies).map(([mode,[label]])=>[label,"study-"+mode])]]
};
const topics = [
  ["基金与组合",scopes["基金"]],
  ["行情与资金",scopes["市场"]],["公司与资产",["company","calc"]],
  ["宏观与利率",scopes["宏观"]],["回测与预警",["research","sentinel"]],["数据与设置",["method"]]
];
const shortNames = {"quotes-focus":"市场走势","global-board":"全球行情","etf-coverage":"ETF 板块轮动","sec-etf-chart":"宽基资金走势","sec-etf-table":"单只 ETF 对比"};
const known = new Map();
for (const tab of Object.values(scopes).flat()) {
  const [title,sections]=groups[tab];
  for (const [group,...pairs] of sections) {
    for (let i=0;i<pairs.length;i+=2) {
      const id=pairs[i];
      known.set(id,{name:i?pairs[i+1]:shortNames[id]||group,title});
    }
  }
}

export function favoriteSections(raw) {
  try {
    const ids = JSON.parse(raw);
    if (Array.isArray(ids)) return [...new Set(ids.filter(id=>known.has(id)))];
  } catch {}
  return [];
}

export function showFinder(dialog, pageIndex) {
  let pins=[];
  try { pins=favoriteSections(localStorage.getItem(key)); } catch {}
  const active = document.querySelector(".tab-panel.active")?.dataset.section;
  const activeStudy = active==="daily-stock" ? document.querySelector("#daily-stock [data-study][aria-pressed=true]")?.dataset.study : "";
  let filter="";
  const recent = recentSections().filter(id=>id!==active && known.has(id)).slice(0,3);
  dialog.innerHTML=`<div class="finder-top">
    <div><h2 id="all-sections-title">板块导航</h2>
      <button type="button" data-page>本页目录</button>
      <button type="button" data-close>关闭</button></div>
    <input type="search" aria-label="搜索所有板块和功能" placeholder="搜全部功能，如 ETF 净值、公司档案">
    <div class="finder-scopes" role="group" aria-label="按类别浏览">
      ${["",...Object.keys(scopes)].map(k=>`<button type="button" data-scope="${k}" aria-pressed="${!k}">${k||"全部"}</button>`).join("")}
    </div>
    <p role="status"></p></div><div class="finder-list"></div>`;
  const input=dialog.querySelector("input");
  const list=dialog.querySelector(".finder-list");
  const status=dialog.querySelector("[role=status]");
  function entry(id,subtitle=false,label) {
    const {name,title}=known.get(id);
    const text=label || (id==="daily-stock" && filter!=="好公司" ? title : name);
    const current=activeStudy && activeStudy!=="screen" && (filter==="好公司" || pins.includes("study-"+activeStudy))
      ? id==="study-"+activeStudy : active===id;
    const pinned=pins.includes(id);
    return `<div class="finder-row">
      <button type="button" data-open="${id}" ${current?'aria-current="page"':""}>
        ${h(text)}${subtitle && !text.startsWith(title)?"<small>"+h(title)+"</small>":""}
      </button>
      <button type="button" data-pin="${id}" aria-label="${pinned?"取消常用":"设为常用"} ${h(text)}" aria-pressed="${pinned}">${pinned?"★":"☆"}</button>
    </div>`;
  }
  const block=(title,items)=>items.length?`<section><h3>${h(title)}</h3><div>${items.join("")}</div></section>`:"";
  function draw() {
    const q=input.value.normalize("NFKC").trim();
    if (q) {
      const matches=findTools(q,known.size);
      list.innerHTML=block("找到 "+matches.length+" 项",matches.map(x=>entry(x.study?"study-"+x.study:x.id,true,x.name))) ||
        '<p>没有找到匹配的功能。试试“资金流”或“持仓”。</p>';
      return;
    }
    const shown=new Set(filter ? [] : [...pins,...recent]);
    const shortcuts=filter ? "" : block("常用",pins.map(id=>entry(id,true)))+
      block("最近看过",recent.filter(id=>!pins.includes(id)).map(id=>entry(id,true)));
    list.innerHTML=shortcuts+topics.map(([title,tabs])=>{
      const items=tabs.filter(tab=>!filter || scopes[filter].includes(tab)).flatMap(tab=>groups[tab][1]);
      const ids=items.map(([,id])=>id).filter(id=>!shown.has(id) && (filter || !id.startsWith("study-")));
      return block(filter==="好公司" ? groups.company[0] : filter==="资产" ? groups.calc[0] : title,ids.map(id=>entry(id)));
    }).join("");
  }
  function setScope(scope) {
    filter=scope;
    for (const b of dialog.querySelectorAll("[data-scope]")) b.setAttribute("aria-pressed",String(b.dataset.scope===scope));
    draw();
    list.scrollTop=0;
    status.textContent="";
  }
  input.oninput=()=>setScope("");
  dialog.onkeydown=e=>{
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="k") {
      e.preventDefault();
      e.stopPropagation();
      input.select();
      return;
    }
    if (e.key==="Enter" && !e.isComposing && e.target===input && input.value.trim()) {
      e.preventDefault();
      list.querySelector("[data-open]")?.click();
    }
  };
  dialog.onclick=e=>{
    const btn=e.target.closest("button");
    if (!btn) {
      if (e.target===dialog) {
        const b=dialog.getBoundingClientRect();
        if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) dialog.close();
      }
      return;
    }
    const {pin,open}=btn.dataset;
    if ("scope" in btn.dataset) {
      input.value="";
      setScope(btn.dataset.scope);
      return;
    }
    if (pin) {
      const adding=!pins.includes(pin);
      pins=adding?[...pins,pin]:pins.filter(x=>x!==pin);
      const label=btn.closest(".finder-row").querySelector("[data-open]").firstChild.textContent.trim();
      try {
        localStorage.setItem(key,JSON.stringify(pins));
        status.textContent=label+(adding?" 已加入常用":" 已从常用移除");
      } catch { status.textContent="浏览器未保存，本次打开有效。"; }
      // Keep the selected row stable even when the favorites group gains a line.
      const top=btn.getBoundingClientRect().top;
      const first=!filter && btn.closest("section")===list.querySelector("section") && !adding && !input.value.trim();
      draw();
      const target=[...list.querySelectorAll("[data-pin]")].filter(el=>el.dataset.pin===pin).at(-1);
      if (first) dialog.querySelector("[data-close]").focus({preventScroll:true});
      else if (target) {
        list.scrollTop+=target.getBoundingClientRect().top-top;
        target.focus({preventScroll:true});
      }
      return;
    }
    dialog.close();
    if ("page" in btn.dataset) pageIndex();
    if (open?.startsWith("study-")) openSection("daily-stock",open.slice(6));
    else if (open) openSection(open);
  };
  draw();
  list.scrollTop=0;
  if (matchMedia("(pointer:fine)").matches) input.focus();
  else dialog.querySelector("[data-close]").focus({preventScroll:true});
}
