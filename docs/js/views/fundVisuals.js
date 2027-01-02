import {plot,bindPlot} from "./fundPlot.js";
import {simulate} from "../fundBook.js";
import {money,signed,cents} from "./fundResearchView.js";

const paths={
  compass:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2.5 5.5L8 16l2.5-5.5Z",
  pair:"M4 5h6v14H4zM14 5h6v14h-6zM4 10h6m4 4h6",
  weights:"M10 3a9 9 0 1 0 11 11H10ZM14 3v7h7a9 9 0 0 0-7-7Z",
  journal:"M5 4h14v16H5ZM3 8h4m-4 4h4m-4 4h4m3-8h5m-5 4h5",
  hk:"M2 20h20M5 17V9h4v8m3 0V5l4-2v14m3 0v-6",
  cn:"M4 20V10m8 10V4m8 16v-7M2 20h20",
  us:"M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18ZM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  bond:"M3 8l9-5 9 5v1H3zM6 12v5m6-5v5m6-5v5M3 20h18",
  gold:"m3 15 3-6h12l3 6v2H3zM7 9l2-4h6l2 4M12 9l-2 8",
  curve:"M3 4v16h18M6 15l5-5 4 2 6-8m-6 0h6v6",
  copy:"M8 8h12v13H8zM4 16V3h11",
  check:"m5 12 4 4L19 6",
  arrow:"M5 12h14m-6-6 6 6-6 6",
};
export const icon=key=>`<svg class="fx-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;

// The same palette and segment order are used by the chart and its visible legend.
export function ring(items,label,value) {
  let offset=0;
  const arcs=items.map(({key,pct},index)=>{
    if(!pct)return "";
    const gap=pct<100?Math.min(.65,pct/4):0;
    const node=`<circle data-slice="${index}" class="fx-${key}" cx="60" cy="60" r="50" pathLength="100"
      stroke-dasharray="${pct-gap} ${100-pct+gap}" stroke-dashoffset="${-offset}" />`;
    offset+=pct;
    return node;
  }).join("");
  return `<div class="fx-ring" aria-hidden="true"><svg viewBox="0 0 120 120" fill="none" stroke-width="13">${arcs}</svg>
    <div><small>${label}</small><b>${value}</b></div></div>`;
}

// The visible rows provide the equivalent keyboard controls for each slice.
export function bindRings(root) {
  const rows=".fx-bucket,[data-allocation]",controls=rows+",[data-slice]";
  function show(grid,row){
    const ring=grid.querySelector(".fx-ring"),text=ring.querySelector("small"),value=ring.querySelector("b");
    text.dataset.initial??=text.textContent;
    value.dataset.initial??=value.textContent;
    const list=Array.from(grid.querySelectorAll(rows)),index=list.indexOf(row);
    for(const el of list)el.classList.toggle("fx-highlight",el===row);
    for(const el of ring.querySelectorAll("[data-slice]"))el.classList.toggle("fx-highlight",Number(el.dataset.slice)===index);
    ring.classList.toggle("fx-inspect",index>=0);
    text.textContent=row?row.firstElementChild.textContent:text.dataset.initial;
    value.textContent=row?row.children[2].textContent:value.dataset.initial;
  }
  function interact(e){
    const el=e.target.closest(controls);
    if(!el||el.contains(e.relatedTarget))return;
    const grid=el.closest(".fx-guide-grid");
    if(!grid)return;
    const row=el.hasAttribute("data-slice")?grid.querySelectorAll(rows)[Number(el.dataset.slice)]:el;
    if(e.type==="click"){
      if(el!==row){row.click();return;}
      if(!row.hasAttribute("data-allocation"))return;
      const on=row.getAttribute("aria-pressed")!=="true";
      for(const r of grid.querySelectorAll(rows))r.setAttribute("aria-pressed",String(on&&r===row));
      show(grid,on?row:null);
      return;
    }
    if(e.pointerType==="touch"||e.type==="focusin"&&!el.matches(":focus-visible"))return;
    const active=grid.querySelector('[data-allocation][aria-pressed="true"]');
    const leaving=e.type==="pointerout"||e.type==="focusout";
    show(grid,leaving?active:row);
  }
  for(const type of ["pointerover","pointerout","focusin","focusout","click"])root.addEventListener(type,interact);
}

export function growthForm(book,total) {
  const inputs=[["base","起始金额（元）",total/100,0,1e9],["add","月投入（元）",book.budget/100,0,1e9],
    ["years","投入年数",10,1,50],["rate","假设年化净收益（%）",0,-90,30]];
  return `<form data-scenario class="fx-scenario">
    <div class="fd-form">${inputs.map(([key,title,value,min,max])=>`<label>${title}
      <input required type="number" name="${key}" min="${min}" max="${max}" step="${key==="years"?1:.01}" value="${value}"></label>`).join("")}</div>
    <div class="fd-actions"><button class="btn-primary">开始试算</button><button class="ctrl-btn" type="reset">恢复初值</button></div>
    <output aria-live="polite"></output><div data-curve></div>
    <small>按月末投入、收益再投资计算，假设年化可填负数。结果只用于比较，不计入真实收益。</small>
  </form>`;
}

export function bindGrowth(root) {
  const form=root.querySelector("[data-scenario]");
  if(!form)return;
  const out=form.querySelector("output"),chart=form.querySelector("[data-curve]");
  function render(){
    chart.replaceChildren();
    out.textContent="";
    if(!form.checkValidity())return;
    const {base,add,years,rate}=Object.fromEntries(new FormData(form));
    const start=cents(base),monthly=cents(add),n=Number(years);
    if(!start&&!monthly){out.textContent="填入起始金额或月投入，就能查看逐年变化。";return;}
    const points=[{balance:start,principal:start}];
    for(let year=1;year<=n;year++){
      const v=simulate(start,monthly,year,Number(rate));
      if(!v){out.textContent="金额超出试算范围，请缩短年数或减小金额。";return;}
      points.push(v);
    }
    const rows=points.map((p,i)=>({x:i/n,value:p.balance,base:p.principal}));
    chart.innerHTML=`<div class="fx-key"><span>假设市值</span><span>累计本金</span></div>
      ${plot(rows,"查看第几年",true)}
      <div class="fd-pair"><small>起点</small><small>拖动查看每年明细</small><small>第 ${n} 年</small></div>`;
    bindPlot(chart,i=>{
      const {balance,principal}=points[i];
      const year=i?"第 "+i+" 年":"起点";
      out.innerHTML=`<div><small>${year} · 假设市值（元）</small><strong>${money(balance)}</strong></div>
        <div><small>累计本金</small><strong>${money(principal)}</strong></div>
        <div><small>差额</small>${signed(balance-principal)}</div>`;
      return year+"，假设市值 "+money(balance)+"，累计本金 "+money(principal);
    });
  }
  form.oninput=e=>{if(e.target.type!=="range")render();};
  form.refreshCurve=render;
  form.onsubmit=e=>{e.preventDefault();render();};
  form.onreset=()=>setTimeout(render,0);
  render();
}

import {placeTool} from "./fundShelf.js";

export function openGrowth(book,total,host,trigger){
  const dialog=document.createElement("dialog");
  dialog.className="fd-dialog fx-pop";
  dialog.setAttribute("aria-label","复利试算");
  dialog.innerHTML=`<div class="fd-section-title"><h2>复利试算</h2><button class="ctrl-btn" type="button" data-close>关闭</button></div>${growthForm(book,total)}`;
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector("[data-close]").onclick=()=>dialog.close();
  bindGrowth(dialog);
  placeTool(dialog,host,trigger);
}
