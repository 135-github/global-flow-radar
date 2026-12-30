import { selectNaturalDateLabels, showTooltip, hideTooltip } from "./chartUtils.js";
import { escHtml } from "./format.js";

// Keep the SVG in CSS-pixel coordinates. When a panel opens, rotates or
// resizes, rebuild its axes and hover positions from the current data only.
const resizeHandlers = new WeakMap();
export function responsiveChart(render) {
  return (container, ...args) => {
    if (!container) return;
    resizeHandlers.get(container)?.disconnect();
    let width = container.clientWidth;
    render(container, ...args);
    let svg = container.querySelector?.("svg");
    if (!svg || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      if (resizeHandlers.get(container) !== observer || !container.clientWidth ||
          width === container.clientWidth) return;
      if (!container.contains(svg)) return observer.disconnect();
      const cursor = svg.dataset.pointIndex;
      width = container.clientWidth;
      render(container, ...args);
      svg = container.querySelector("svg");
      if (!svg) return observer.disconnect();
      if (cursor != null) svg.restorePoint?.(Number(cursor));
    });
    resizeHandlers.set(container, observer);
    observer.observe(container);
  };
}

export function dateLabels(dates, width) {
  const first = dates[0] || "", last = dates.at(-1) || "";
  const acrossYears = first.length === 10 && Date.parse(last)-Date.parse(first)>180*864e5;
  const space = first.length > 10 && first.slice(0,10)!==last.slice(0,10) ? 90 : 64;
  const count = Math.max(2, Math.min(8, Math.floor(width / space)));
  const labels = selectNaturalDateLabels(dates, count);
  if (labels.length>1 && acrossYears && labels.at(-1).idx < dates.length-1) {
    labels[labels.length-1] = {idx:dates.length-1};
  }
  // Weekly / monthly data can span years even with very few observations.
  return labels.map(({idx,text}) => ({
    idx, text:first.length===7 || acrossYears ? dates[idx].slice(0,7) : text
  })).filter(({idx},i,list)=>!i || list[i-1].idx!==idx);
}

// Reserve space for every legend row, including in downloaded SVG / PNG files.
export function plotLegend(items, width, color) {
  let x = 4, y = 14;
  const svg = items.map(({label, color:ink, isBar, dashed, opacity=.7}) => {
    const text = String(label);
    const size = Array.from(text).reduce((n,c)=>n+(/[^ -~]/.test(c)?11:7),0);
    if (x>4 && x+size+22>width) { x=4; y+=19; }
    const mark = isBar
      ? `<rect y="-8" width="10" height="8" rx="1.5" fill="${ink}" opacity="${opacity}"/>`
      : `<path d="M0 -4H12" stroke="${ink}" stroke-width="2" ${dashed?'stroke-dasharray="4 2"':""}/>`;
    const fit = size > width-24 ? `textLength="${width-24}" lengthAdjust="spacingAndGlyphs"` : "";
    const group = `<g transform="translate(${x} ${y})">${mark}<text x="16" font-size="11" fill="${color}" ${fit}>${escHtml(text)}</text></g>`;
    x += size+32;
    return group;
  }).join("");
  return {svg, bottom:y+14};
}

export function attachSimpleHover(container, xPos, htmlBuilder) {
  const svg = container.querySelector(".simple-svg");
  const vline = container.querySelector(".crosshair-v");
  if (!svg || !vline || !xPos.length) return;
  // Keep the inspector inside the chart so a redraw disposes its events and selection.
  const dock = document.createElement("div");
  dock.className = "point-inspector";
  dock.innerHTML = `<div class="plot-tools" role="group" aria-label="逐点读数">
    <button type="button" data-point="prev" aria-label="上一个数据点">‹</button>
    <span class="point-status"></span>
    <button type="button" data-point="next" aria-label="下一个数据点">›</button>
    <button type="button" data-point="last" title="最后一个数据点">${container.id==="chart-v8-mc" ? "期末" : "最新"}</button>
    <button type="button" data-point="clear" hidden>收起</button>
    </div><div class="point-values" role="status" aria-atomic="true" hidden></div>`;
  svg.after(dock);
  svg.setAttribute("tabindex","0");
  svg.setAttribute("aria-description","点按或横向拖动读数，左右键切换，Home 和 End 跳到两端，Esc 收起");
  const [prev,next,last,clear] = dock.querySelectorAll("button");
  const position = dock.querySelector(".point-status");
  const values = dock.lastElementChild;
  const end = xPos.length - 1;
  let index = -1, drag;
  function line(i) {
    if (i >= 0) {
      const x = xPos[i].toFixed(1);
      vline.setAttribute("x1", x);
      vline.setAttribute("x2", x);
    }
    vline.setAttribute("opacity", i < 0 ? "0" : "0.9");
  }
  function pin(i) {
    if (i >= 0) hideTooltip();
    index = Math.max(-1, Math.min(i,end));
    if (index < 0) delete svg.dataset.pointIndex;
    else svg.dataset.pointIndex = String(index);
    line(index);
    clear.hidden = values.hidden = index < 0;
    position.textContent = index < 0 ? "点按或横滑查数" : `${index+1} / ${end+1}`;
    prev.disabled = index === 0;
    next.disabled = last.disabled = index === end;
    values.innerHTML = index < 0 ? "" : htmlBuilder(index);
  }
  svg.restorePoint = pin;
  pin(-1);
  const step = by => pin(index < 0 ? (by < 0 ? end : 0) : Math.max(0,index+by));
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);
  last.onclick = () => pin(end);
  clear.onclick = () => { pin(-1); svg.focus({preventScroll:true}); };
  svg.onkeydown = dock.onkeydown = e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "Home") pin(0);
    else if (e.key === "End") pin(end);
    else if (e.key === "Escape" && index >= 0) clear.click();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  function nearest(clientX) {
    const rect = svg.getBoundingClientRect();
    const x = (clientX - rect.left) / Math.max(1,rect.width) * svg.viewBox.baseVal.width;
    let best = 0;
    for (let i=1; i<=end; i++) {
      if (Math.abs(xPos[i]-x) < Math.abs(xPos[best]-x)) best = i;
    }
    return best;
  }
  svg.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, active:false};
    svg.setPointerCapture(e.pointerId);
  };
  svg.onpointermove = e => {
    if (drag && e.pointerId === drag.id) {
      if (!drag.active) {
        const dx = Math.abs(e.clientX-drag.x);
        if (dx < 5 || dx <= Math.abs(e.clientY-drag.y)) return;
        drag.active = true;
      }
      const i = nearest(e.clientX);
      if (i !== index) pin(i);
    } else if (!drag && e.pointerType==="mouse" && index<0) {
      const i = nearest(e.clientX);
      line(i);
      showTooltip(e,htmlBuilder(i),svg.getBoundingClientRect());
    }
  };
  svg.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    if (drag.active || Math.abs(e.clientY-drag.y)<7) pin(nearest(e.clientX));
    drag = null;
  };
  svg.onlostpointercapture = svg.onpointercancel = e => {
    if (drag?.id === e.pointerId) drag = null;
  };
  svg.onpointerleave = () => { if (index < 0) { line(-1); hideTooltip(); } };
}
