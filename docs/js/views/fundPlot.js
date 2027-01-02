// Keep calendar spacing on the chart, with one keyboard step per observation.
export function nearestPoint(xs,x){
  let lo=0,hi=xs.length-1;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(x>(xs[mid]+xs[mid+1])/2)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

export function scrub(chart,slider,xs,show){
  const inspect=e=>{
    const box=chart.getBoundingClientRect();
    if(!box.width)return;
    const i=nearestPoint(xs,(e.clientX-box.left)/box.width);
    if(i!==slider.valueAsNumber)show(i);
  };
  // Wait for intent on a touchscreen. A vertical swipe must leave the last reading alone.
  let touch=null;
  chart.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    chart.setPointerCapture(e.pointerId);
    if(e.pointerType==="touch"){
      touch={x:e.clientX,y:e.clientY};
      return;
    }
    e.preventDefault();
    inspect(e);
  };
  chart.onpointermove=e=>{
    if(!e.isPrimary)return;
    if(e.pointerType==="mouse"&&!e.buttons){inspect(e);return;}
    if(!chart.hasPointerCapture(e.pointerId))return;
    if(e.pointerType==="touch"&&touch){
      const dx=Math.abs(e.clientX-touch.x),dy=Math.abs(e.clientY-touch.y);
      if(Math.max(dx,dy)<6)return;
      touch=null;
      if(dy>=dx){chart.releasePointerCapture(e.pointerId);return;}
    }
    inspect(e);
  };
  chart.onpointerup=e=>{
    if(e.isPrimary&&e.pointerType==="touch"&&chart.hasPointerCapture(e.pointerId)){
      if(!touch||Math.abs(e.clientY-touch.y)<6)inspect(e);
      touch=null;
    }
  };
  chart.onpointercancel=()=>{touch=null;};
  slider.oninput=()=>show(slider.valueAsNumber);
  show(xs.length-1);
}

let paintId=0;
// x is a fraction of the interval. y values stay in fen until projected.
export function plot(rows,label,zero=false){
  const values=rows.flatMap(r=>[r.value,r.base]);
  const low=zero?0:Math.min(...values),high=Math.max(...values);
  const y=v=>high===low?50:94-(v-low)*88/(high-low);
  const line=key=>rows.map(r=>(r.x*400).toFixed(3)+","+y(r[key]).toFixed(3)).join(" ");
  const id="fund-wash-"+(++paintId),path=line("value");
  return `<div class="fx-plot">
    <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".23"/>
        <stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
      </linearGradient></defs>
      <path class="fx-grid" d="M0 6H400M0 35H400M0 65H400M0 94H400"/>
      <polygon fill="url(#${id})" points="0,100 ${path} 400,100"/>
      <polyline class="fx-value" points="${path}"/>
      <polyline class="fx-base" points="${line("base")}"/>
    </svg>
    <div class="fx-cursor" aria-hidden="true"><i></i></div>
  </div>
  <input type="range" aria-label="${label}" min="0" max="${rows.length-1}" value="${rows.length-1}">`;
}

export function bindPlot(root,show){
  const svg=root.querySelector(".fx-plot svg"),slider=root.querySelector('input[type="range"]');
  const cursor=root.querySelector(".fx-cursor");
  // Reuse the exact vertices for hit testing so even sparse dates align to the line.
  const points=svg.querySelector(".fx-value").points;
  scrub(svg,slider,Array.from(points,p=>p.x/400),i=>{
    slider.value=String(i);
    cursor.style.left=points[i].x/4+"%";
    cursor.firstElementChild.style.top=points[i].y+"%";
    slider.setAttribute("aria-valuetext",show(i));
  });
}
