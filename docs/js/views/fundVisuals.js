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
  const target=e=>{
    const slice=e.target.closest("[data-slice]");
    if(!slice)return;
    return slice.closest(".fx-guide-grid").querySelectorAll(".fx-bucket,.fg-line:not(.fg-head)")[Number(slice.dataset.slice)];
  };
  root.addEventListener("pointerover",e=>target(e)?.classList.add("fx-highlight"));
  root.addEventListener("pointerout",e=>target(e)?.classList.remove("fx-highlight"));
  root.addEventListener("click",e=>{
    const row=target(e);
    if(row){row.click();return;}
    const item=e.target.closest("[data-allocation]");
    if(!item)return;
    const grid=item.closest(".fx-guide-grid");
    const caption=grid.querySelector(".fx-ring small"),value=grid.querySelector(".fx-ring b");
    const on=item.getAttribute("aria-pressed")!=="true";
    for(const l of grid.querySelectorAll("[data-allocation]"))l.setAttribute("aria-pressed",String(on&&item===l));
    caption.dataset.start??=caption.textContent;
    value.dataset.start??=value.textContent;
    caption.textContent=on?item.firstElementChild.textContent:caption.dataset.start;
    value.textContent=on?item.children[2].textContent:value.dataset.start;
  });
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
    const high=Math.max(...points.flatMap(p=>[p.principal,p.balance]),1);
    const y=v=>+(143-v/high*129).toFixed(2);
    const x=i=>i/n*320;
    const path=key=>points.map((p,i)=>`${i?"L":"M"}${x(i)},${y(p[key])}`).join("");
    chart.innerHTML=`<div class="fx-key"><span>假设市值</span><span>累计本金</span></div>
      <svg viewBox="0 0 320 148" preserveAspectRatio="none" aria-hidden="true">
        <path class="fx-grid" d="M0 14H320M0 57H320M0 100H320M0 143H320"/>
        <path class="fx-area" d="${path("balance")}V143H0Z"/>
        <path class="fx-value" d="${path("balance")}"/><path class="fx-base" d="${path("principal")}"/>
        <line y1="0" y2="145"/><circle r="4.5"/>
      </svg>
      <input type="range" min="0" max="${n}" value="${n}" aria-label="查看第几年">
      <div class="fd-pair"><small>起点</small><small>拖动查看每年明细</small><small>第 ${n} 年</small></div>`;
    const svg=chart.querySelector("svg"),slider=chart.querySelector("input");
    const line=svg.querySelector("line"),dot=svg.querySelector("circle");
    function show(i){
      const {balance,principal}=points[i];
      slider.value=i;
      const year=i?"第 "+i+" 年":"起点";
      slider.setAttribute("aria-valuetext",year);
      out.innerHTML=`<div><small>${year} · 假设市值（元）</small><strong>${money(balance)}</strong></div>
        <div><small>累计本金</small>${money(principal)}</div>
        <div><small>差额</small>${signed(balance-principal)}</div>`;
      line.setAttribute("x1",x(i));line.setAttribute("x2",x(i));
      dot.setAttribute("cx",x(i));dot.setAttribute("cy",y(balance));
    }
    const inspect=e=>{
      const rect=svg.getBoundingClientRect();
      const i=Math.round(n*Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)));
      if(i!==slider.valueAsNumber)show(i);
    };
    svg.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary)return;
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      inspect(e);
    };
    svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))inspect(e);};
    slider.oninput=()=>show(slider.valueAsNumber);
    show(n);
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
