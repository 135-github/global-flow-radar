import { escHtml as h } from "../format.js";
import { findTools, spaces, openSection, recentSections } from "../navigation.js";

const key = "gfr_favorite_sections";
const groups = Object.entries(spaces).filter(([id])=>!["detail","explorer"].includes(id));
const known = new Map();
for (const [, [title,sections]] of groups) {
  for (const [group,...pairs] of sections) {
    for (let i=0;i<pairs.length;i+=2) {
      known.set(pairs[i],{name:i?pairs[i+1]:group, title});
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
  const recent = recentSections().filter(id=>id!==active && known.has(id)).slice(0,3);
  dialog.innerHTML=`<div class="finder-top">
    <div><h2 id="all-sections-title">板块导航</h2>
      <button type="button" data-page>本页目录</button>
      <button type="button" data-close>关闭</button></div>
    <input type="search" aria-label="搜索所有板块和功能" placeholder="搜功能，例如 净值、回测、压力测试">
    <p role="status"></p></div><div class="finder-list"></div>`;
  const input=dialog.querySelector("input");
  const list=dialog.querySelector(".finder-list");
  const status=dialog.querySelector("[role=status]");
  function entry(id,subtitle=false,label) {
    const {name,title}=known.get(id);
    const pinned=pins.includes(id);
    return `<div class="finder-row">
      <button type="button" data-open="${id}" ${active===id?'aria-current="page"':""}>
        ${h(label||name)}${subtitle?"<small>"+h(title)+"</small>":""}
      </button>
      <button type="button" data-pin="${id}" aria-label="${pinned?"取消常用":"设为常用"} ${h(name)}" aria-pressed="${pinned}">${pinned?"★":"☆"}</button>
    </div>`;
  }
  const block=(title,items)=>items.length?`<section><h3>${h(title)}</h3><div>${items.join("")}</div></section>`:"";
  function draw() {
    const q=input.value.normalize("NFKC").trim();
    if (q) {
      const matches=findTools(q,known.size);
      list.innerHTML=block("找到 "+matches.length+" 项",matches.map(x=>entry(x.id,true,x.name))) ||
        '<p>没有找到匹配的功能。试试“资金流”或“持仓”。</p>';
      return;
    }
    const shown=new Set([...pins,...recent]);
    list.innerHTML=block("常用",pins.map(id=>entry(id,true)))+
      block("最近看过",recent.filter(id=>!pins.includes(id)).map(id=>entry(id,true)))+
      groups.map(([, [title,items]])=>block(title,items.filter(([,id])=>!shown.has(id)).map(([,id])=>entry(id)))).join("");
  }
  input.oninput=()=>{draw();list.scrollTop=0;status.textContent="";};
  dialog.onkeydown=e=>{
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
    if (pin) {
      const adding=!pins.includes(pin);
      pins=adding?[...pins,pin]:pins.filter(x=>x!==pin);
      const label=known.get(pin).name;
      try {
        localStorage.setItem(key,JSON.stringify(pins));
        status.textContent=label+(adding?" 已加入常用":" 已从常用移除");
      } catch { status.textContent="浏览器未保存，本次打开有效。"; }
      // Keep the selected row stable even when the favorites group gains a line.
      const top=btn.getBoundingClientRect().top;
      const first=btn.closest("section")===list.querySelector("section") && !adding && !input.value.trim();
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
    if (open) openSection(open);
  };
  draw();
  list.scrollTop=0;
  if (matchMedia("(pointer:fine)").matches) input.focus();
  else dialog.querySelector("[data-close]").focus({preventScroll:true});
}
