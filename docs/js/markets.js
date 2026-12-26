import { loadSymbolHistory } from "./data.js";
import { escHtml as h, fmtNum, fmtSigned, valClass } from "./format.js";

const $ = id => document.getElementById(id);
const finite = Number.isFinite;
const markets = [
  ["000001", "上证指数", "CN"], ["HSI", "恒生指数", "HK"],
  ["SPY", "标普 500 ETF", "US"], ["GLD", "黄金 ETF", "AU"]
];
const star = "M0-5 1.12-1.55 4.76-1.55 1.82.59 2.94 4.05 0 1.91-2.94 4.05-1.82.59-4.76-1.55-1.12-1.55Z";
function insignia(region) {
  const graphics = {
    CN: `<rect width="24" height="24" fill="#ed303c"/><g fill="#ffdf4b"><path transform="translate(8.3 10.2) scale(.86)" d="${star}"/>${[[13,4],[16,6.8],[16,10.1],[13.5,13.2]].map(([x,y])=>`<path transform="translate(${x} ${y}) scale(.23)" d="${star}"/>`).join("")}</g>`,
    HK: `<rect width="24" height="24" fill="#e42534"/>${[0,72,144,216,288].map(angle=>`<path fill="white" transform="rotate(${angle} 12 12)" d="M12 12C7 9 10 4 14.5 4.2c-2.5 1.3 1.6 5-2 6.3C11 9 12 7.6 12 7.6S10.3 9.6 12 12"/>`).join("")}`,
    US: `<rect width="24" height="24" fill="white"/><path stroke="#dc334e" stroke-width="1.85" d="M0 1H24M0 4.67H24M0 8.34H24M0 12H24M0 15.67H24M0 19.34H24M0 23H24"/><path fill="#2a559c" d="M0 0h12v13H0z"/><path stroke="white" stroke-width="1.2" stroke-dasharray="1.2 1.6" d="M1 4h11M2 6.7h10M1 9.5h11"/>`,
    AU: '<circle cx="12" cy="12" r="12" fill="#fff0d0"/><path fill="#f3af19" d="M9 6h6l2 5H7zM5 12h5l2 5H3zm9 0h5l2 5h-9z"/><path fill="#cb8506" d="M14 6h1l2 5h-1.6zM9 12h1l2 5h-1.7zm9 0h1l2 5h-1.7z"/>'
  };
  return `<svg class="market-badge" viewBox="0 0 24 24" aria-hidden="true">${graphics[region]}</svg>`;
}

function miniature(series, key) {
  if (!series || series.length < 2 || !series.every(finite)) return "";
  const low = Math.min(...series), span = Math.max(...series) - low;
  const pts = series.map((p,i) =>
    (i*104/(series.length-1)).toFixed(1) + "," + (span ? 39-(p-low)*34/span : 21).toFixed(1)).join(" ");
  return `<svg class="mini-area" viewBox="0 0 104 48" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="mini-${key}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".23"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,48 ${pts} 104,48" fill="url(#mini-${key})"/>
    <polyline points="${pts}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/>
  </svg>`;
}
export function marketCards(latest, selected) {
  const rows = latest.global_markets || [];
  return markets.map(([id,label,region]) => {
    const item = rows.find(row=>row.id===id);
    const delta = finite(item?.price) && finite(item?.prev_close) ? item.price - item.prev_close : null;
    return `<button type="button" class="market-tile" data-market-id="${id}" ${item ? "" : "disabled"} aria-pressed="${selected===id}" title="${label} · ${id} · ${h(item?.as_of || "暂无")} 收盘 · 近 20 个交易日">
      <span class="tile-head">${insignia(region)}${label}<time>${h(item?.as_of?.slice(5).replace("-","/") || "—")}</time></span>
      <span class="tile-body ${valClass(item?.change_pct)}"><span class="tile-values"><b>${fmtNum(item?.price)}</b>
        <span><strong>${fmtSigned(item?.change_pct,2,"%")}</strong><span>${fmtSigned(delta)}</span></span></span>
        ${miniature(item?.sparkline,id)}
      </span></button>`;
  }).join("");
}

// Calendar window, clamped to the last day of the target month. Only observed
// trading days get a column, including zero volume but excluding absent closes.
export function windowBars(bars, months) {
  const observed = (bars || []).filter(r => /^\d{4}-\d\d-\d\d$/.test(r?.[0]) && finite(r[4]) && r[4] > 0);
  if (!observed.length) return [];
  const d = new Date(observed.at(-1)[0]);
  if (!finite(+d)) return [];
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth()-months+1,0);
  d.setUTCDate(Math.min(day,d.getUTCDate()));
  const start = d.toISOString().slice(0,10);
  return observed.filter(r=>r[0]>=start);
}
export function volume(value, unit) {
  if (!finite(value)) return "—";
  const scale = value >= 1e8 ? 1e8 : value >= 1e4 ? 1e4 : 1;
  return fmtNum(value/scale,scale===1?0:2) + (scale===1e8?"亿":scale===1e4?"万":"") + (unit==="HKD"?"港元":unit==="shares"?"股":"");
}

let selected = "000001", months = 6, token = 0, series, observer, cursor = -1;
let inspectPoint, moveTo, drawnWidth, drawnHeight;
function draw() {
  const host = $("trend-canvas");
  const w = host.clientWidth, height = host.clientHeight;
  if (!w || !height || !series) return;
  drawnWidth = w;
  drawnHeight = height;
  const rows = windowBars(series.bars, months);
  cursor = -1;
  inspectPoint = moveTo = null;
  if (rows.length < 2) {
    host.innerHTML = '<button type="button" class="ctrl-btn" data-retry-chart>走势暂缺，点击重试</button>';
    $("trend-data").textContent = "未取得相同批次的日线数据";
    return;
  }
  const first=rows[0], last=rows.at(-1), net=100*(last[4]/first[4]-1);
  const prices=rows.map(r=>r[4]), units=series.volume_unit, amount=units==="HKD"?"成交额":"成交量";
  const n=rows.length, min=Math.min(...prices), max=Math.max(...prices);
  const low=min-(max-min)*.08, high=max+(max-min)*.08;
  const raw=(high-low || min*.01)/4, factor=10**Math.floor(Math.log10(raw));
  const tick=([1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*factor>=raw)||10)*factor;
  const floor=Math.floor(low/tick)*tick, ceil=Math.max(floor+tick,Math.ceil(high/tick)*tick);
  const maxVol=Math.max(0,...rows.map(r=>finite(r[5])?r[5]:0));
  const left=max>=10000?57:48, right=w-13, top=12, bottom=height-29;
  const end=maxVol ? bottom-Math.round(height*.20) : bottom;
  const dx=(right-left)/(n-1), bw=Math.max(.7, Math.min(12,dx*.64));
  const points=prices.map((p,i)=>[+(left+dx*i).toFixed(2), +(end-(p-floor)*(end-top)/(ceil-floor)).toFixed(2)]);
  const dateAt=i=>rows[i][0].slice(months>=12?0:5, months>=12?7:10).replace("-","/");
  const grid=[];
  for(let j=0;j<=Math.round((ceil-floor)/tick);j++){
    const y=top+j*tick*(end-top)/(ceil-floor);
    grid.push(`<path class="chart-gridline" d="M${left} ${y}H${right}"/><text x="${left-10}" y="${y+4}" text-anchor="end">${fmtNum(ceil-j*tick, tick%1 ? 2:0)}</text>`);
  }
  const ticks=Math.min(n-1, Math.max(2, Math.min(Math.floor((right-left)/(months>=12?94:75)),7)));
  for(let j=0;j<=ticks;j++) {
    const i=Math.round(j*(n-1)/ticks);
    grid.push(`<text x="${points[i][0]}" y="${height-4}" text-anchor="${j===0?"start":j===ticks?"end":"middle"}">${dateAt(i)}</text>`);
  }
  const columns = maxVol ? rows.map((r,i)=>{
    if (!finite(r[5]) || r[5]<=0) return "";
    const len=Math.max(1,(bottom-end-12)*r[5]/maxVol);
    return `<rect x="${points[i][0]-bw/2}" y="${bottom-len}" width="${bw}" height="${len}" rx=".8" fill="var(--${r[4]>=(r[1]??r[4])?"up":"down"})"/>`;
  }).join("") : "";
  const [x,y]=points.at(-1);
  const line=points.map((p,i)=>(i===0 || (Date.parse(rows[i][0])-Date.parse(rows[i-1][0]))>864e6 ? "M" : "L")+p.join(",")).join("");
  const fill=line.slice(1).split("M").map(seg=>`M${seg}V${end}H${seg.split(",")[0]}Z`).join("");
  host.innerHTML=`<svg viewBox="0 0 ${w} ${height}" class="price-trace" role="img" aria-label="${h(series.symbol)}，${first[0]} 至 ${last[0]}，末日收盘 ${last[4]}">
    <defs><linearGradient id="trend-wash" x2="0" y2="1"><stop stop-color="var(--chart-blue)" stop-opacity=".21"/><stop offset="1" stop-color="var(--chart-blue)" stop-opacity=".008"/></linearGradient></defs>
    ${grid.join("")}<g opacity=".50">${columns}</g>
    <path d="${fill}" fill="url(#trend-wash)"/>
    <path d="${line}" stroke="var(--chart-blue)" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
    <circle cx="${x}" cy="${y}" r="7" fill="var(--chart-blue)" opacity=".14"/>
    <circle cx="${x}" cy="${y}" r="3.8" fill="var(--chart-blue)" stroke="var(--panel)" stroke-width="1.6"/>
    <g id="trace-guide" visibility="hidden"><path d="M0 ${top}V${bottom}" stroke="var(--text-dim)" stroke-dasharray="3 3"/><circle r="4.4" fill="var(--chart-blue)" stroke="var(--panel)" stroke-width="2"/></g>
  </svg><div class="trace-tip" role="status" hidden></div>`;
  $("trend-data").innerHTML=`<span>区间涨跌 <b class="${valClass(net)}">${fmtSigned(net,2,"%")}</b></span><span>${last[0].slice(5).replace("-","/")} ${amount} <b>${volume(last[5],units)}</b></span><span>${first[0]} 至 ${last[0]}</span>`;
  const guide=$("trace-guide"), tip=host.lastElementChild;
  inspectPoint=index=>{
    if(index===cursor) return;
    cursor=index;
    guide.setAttribute("visibility",cursor<0?"hidden":"visible");
    tip.hidden=cursor<0;
    if (cursor<0) return;
    const [x,y]=points[cursor], r=rows[cursor];
    guide.setAttribute("transform","translate("+x+" 0)");
    guide.lastElementChild.setAttribute("cy",y);
    tip.innerHTML=`<strong>${r[0]}</strong><br>收盘　${fmtNum(r[4])}<br>${amount}　${volume(r[5],units)}`;
    tip.style.left=Math.max(0,x+tip.offsetWidth+16>w ? x-tip.offsetWidth-12 : x+12)+"px";
  };
  moveTo=(x,offset)=>inspectPoint(Math.max(0,Math.min(n-1,x==null ? (cursor<0?n-1:cursor+offset) : Math.round((x-left)/dx))));
}

async function choose(id) {
  const serial=++token;
  selected=id;
  const title=markets.find(item=>item[0]===id)[1];
  $("trend-link").textContent=title+" ↗";
  $("trend-link").href="#/symbol/"+id;
  $("trend-link").title="查看 "+id+" 的详细行情";
  $("quotes-focus").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.marketId===id)));
  const canvas=$("trend-canvas");
  series=inspectPoint=moveTo=null;
  canvas.innerHTML='<div class="skeleton"></div>';
  $("trend-data").textContent="正在读取日线…";
  const loaded=await loadSymbolHistory(id).catch(()=>null);
  if (serial!==token) return;
  series=loaded || {};
  drawnWidth=drawnHeight=0;
  draw();
}

export function mountMarkets(latest) {
  const tiles=$("quotes-focus"), canvas=$("trend-canvas");
  if (!tiles || !canvas) return;
  if (!markets.some(([id])=>id===selected && latest.global_markets.some(r=>r.id===id))) {
    selected=markets.find(([id])=>latest.global_markets.some(r=>r.id===id))?.[0] || "000001";
  }
  tiles.innerHTML=marketCards(latest,selected);
  if (!observer) {
    tiles.onclick=e=>{
      const button=e.target.closest("[data-market-id]");
      if (button && button.dataset.marketId!==selected) choose(button.dataset.marketId);
    };
    $("trend-period").onclick=e=>{
      if (!e.target.dataset.months) return;
      months=Number(e.target.dataset.months);
      for(const button of e.currentTarget.children) button.setAttribute("aria-pressed",String(button===e.target));
      draw();
    };
    canvas.onpointermove=e=>moveTo?.(e.clientX-canvas.getBoundingClientRect().left);
    canvas.onpointerdown=canvas.onpointermove;
    canvas.onpointerleave=canvas.onblur=()=>inspectPoint?.(-1);
    canvas.onclick=e=>{if(e.target.closest("[data-retry-chart]")) choose(selected);};
    canvas.onkeydown=e=>{
      if (e.key==="Escape") inspectPoint?.(-1);
      if (["ArrowLeft","ArrowRight"].includes(e.key)) {
        e.preventDefault(); moveTo?.(null,e.key==="ArrowLeft"?-1:1);
      }
    };
    const expand=$("expand-trend");
    expand.onclick=()=>{
      const big=$("trend").classList.toggle("wide-trend");
      expand.setAttribute("aria-pressed",String(big));
      expand.title=big?"还原走势图 (Esc)":"放大走势图";
    };
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape" && $("trend").classList.contains("wide-trend")) expand.click();
    });
    observer=new ResizeObserver(()=>{
      // The first resize notification may describe the chart we just drew.
      if (canvas.clientWidth!==drawnWidth || canvas.clientHeight!==drawnHeight) draw();
    });
    observer.observe(canvas);
  }
  choose(selected);
}
