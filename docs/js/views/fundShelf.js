import {groups} from "../fundBook.js";
import {escHtml as h} from "../format.js";

const aliases={large:"沪深300 hs300",broad:"中证a500",nas:"纳指 纳斯达克100 nasdaq ndx",
  sp:"标普500 sp500 s&p500",short:"政金债 政策性金融债",bank:"国开债",gold:"黄金 gold"};
const normalize=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[\s·()\-]/g,"");
export const shareClass=row=>normalize(row.name).match(/([ac])类?(?:人民币)?$/)?.[1].toUpperCase()||"";

export function fundFilter(query){
  const terms=[],classes=new Set();
  for(const word of String(query??"").normalize("NFKC").trim().split(/\s+/)){
    const term=normalize(word);
    // A500, Nasdaq and company names can contain A or C without identifying a share class.
    const parts=term.match(/^(.*?)([ac])类?$/);
    if(parts&&(!parts[1]||/[\u3400-\u9fff\d]$|etf$|qdii$|lof$|nasdaq$/.test(parts[1]))){
      classes.add(parts[2].toUpperCase());
      if(parts[1])terms.push(parts[1]);
    }else if(term)terms.push(term);
  }
  if(!terms.length&&!classes.size)return ()=>true;
  return row=>{
    if(classes.size&&(classes.size!==1||!classes.has(shareClass(row))))return false;
    const fields=[row.code,row.name,groups[row.group]?.[0],...(aliases[row.group]||"").split(" ")].map(normalize);
    return terms.every(term=>fields.some(field=>field.includes(term)));
  };
}

// Horizontal drags and buttons move a single card. Vertical page scroll and pinch stay native.
export function pager(label,count,expanded=false){
  return `<div class="fs-pager" data-pager>
    <strong role="status"><span data-current>1</span><span class="fs-slash"> / </span>${count} ${label==="基金"?"只":"个"}${h(label)}</strong>
    <button type="button" data-step="-1" aria-label="上一个${h(label)}" disabled>‹</button>
    <button type="button" data-step="1" aria-label="下一个${h(label)}">›</button>
    <button type="button" data-layout aria-pressed="${expanded}">${expanded?"滑动":"平铺"}</button>
  </div>`;
}

export function bindShelf(root,view){
  const strip=root.querySelector("[data-strip]"),bar=root.querySelector("[data-pager]");
  if(!strip)return;
  const cards=Array.from(strip.children);
  if(cards.length===1){
    cards[0].toggleAttribute("data-current-card",true);
    return;
  }
  if(!bar||!cards.length)return;
  const prev=bar.querySelector('[data-step="-1"]'),next=bar.querySelector('[data-step="1"]');
  const layout=bar.querySelector("[data-layout]");
  const current=bar.querySelector("[data-current]");
  const gap=()=>cards[1].offsetLeft-cards[0].offsetLeft;
  let anchor=0,frame;
  function show(i){
    if(drag?.moved)return;
    anchor=Math.max(0,Math.min(i,cards.length-1));
    view.key=cards[anchor].dataset.item;
    current.textContent=String(anchor+1);
    prev.disabled=anchor===0;
    next.disabled=anchor===cards.length-1;
    cards.forEach((el,n)=>el.toggleAttribute("data-current-card",n===anchor));
  }
  function move(i){
    show(i);
    // Padding at the end lets even the last card become the first visible result.
    strip.scrollLeft=anchor*gap();
  }
  function sync(){
    strip.classList.toggle("fs-flat",view.expanded);
    prev.hidden=next.hidden=!!view.expanded;
    layout.textContent=view.expanded?"滑动":"平铺";
    layout.setAttribute("aria-pressed",String(!!view.expanded));
    bar.classList.toggle("fs-all",!!view.expanded);
    if(!view.expanded)move(Math.max(0,cards.findIndex(el=>el.dataset.item===view.key)));
  }
  bar.onclick=e=>{
    const b=e.target.closest("button");
    if(b?.dataset.step)move(anchor+Number(b.dataset.step));
    else if(b===layout){view.expanded=!view.expanded;sync();}
  };
  strip.onscroll=()=>{
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(!strip.isConnected||view.expanded||!strip.clientWidth||!gap())return;
      show(Math.round(strip.scrollLeft/gap()));
    });
  };
  let drag;
  strip.onpointerdown=e=>{
    if(view.expanded||!e.isPrimary||e.button||e.target.closest("input,select,label"))return;
    if(e.pointerType==="mouse"&&e.target.closest("button,a,summary"))return;
    drag={x:e.clientX,y:e.clientY,i:anchor,id:e.pointerId};
    if(e.pointerType==="mouse")strip.setPointerCapture(e.pointerId);
  };
  strip.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x;
    if(!drag.moved&&Math.abs(dx)>6&&Math.abs(dx)>Math.abs(e.clientY-drag.y)){
      drag.moved=true;
      strip.setPointerCapture(e.pointerId);
      strip.classList.add("fs-drag");
    }
    if(drag.moved){
      const step=gap();
      strip.scrollLeft=drag.i*step-Math.max(-step,Math.min(dx,step));
    }
  };
  function release(e){
    if(e.pointerId!==drag?.id)return;
    const {i,x,moved}=drag;
    drag=null;
    const distance=x-e.clientX;
    if(moved)move(e.type==="pointerup"&&Math.abs(distance)>36?i+Math.sign(distance):i);
    strip.classList.remove("fs-drag");
  }
  strip.onpointerup=strip.onpointercancel=release;
  // A touched child releases its implicit capture when the rail takes it over.
  strip.onlostpointercapture=e=>{if(e.target===strip)release(e);};
  strip.onkeydown=e=>{
    if(view.expanded||e.target!==strip||e.altKey||e.ctrlKey||e.metaKey)return;
    const dest={ArrowLeft:anchor-1,ArrowRight:anchor+1,Home:0,End:cards.length-1}[e.key];
    if(typeof dest==="number"){e.preventDefault();move(dest);}
  };
  // Do not let Tab stop on a cropped action.
  strip.onfocusin=e=>{
    const card=e.target.closest("[data-item]");
    if(view.expanded||!card)return;
    const pos=card.getBoundingClientRect(),box=strip.getBoundingClientRect();
    if(pos.left<box.left-1||pos.right>box.right+1)move(cards.indexOf(card));
  };
  sync();
}

// Non-modal tools take their own space. Paint and lazy data loads can replace the originating button.
let active;
export function closeTool(restore=false){
  if(!active)return;
  const {panel}=active;
  active.restore=restore;
  panel.close();
  panel.remove();
  active=null;
}
export function placeTool(panel,host,trigger){
  closeTool();
  const cmd=trigger?.dataset.fund;
  const entry={panel,restore:true};
  active=entry;
  const slot=host.querySelector("[data-tool-slot]");
  slot.append(panel);
  panel.classList.add("fs-inline");
  panel.show();
  const leave=()=>{if(active===entry)closeTool();};
  const escape=e=>{
    if(active!==entry||e.key!=="Escape"||e.defaultPrevented||e.isComposing||
       document.querySelector("dialog:modal")||e.target.matches("input[type=search]:not(:placeholder-shown)"))return;
    e.preventDefault();
    closeTool(true);
  };
  window.addEventListener("hashchange",leave);
  document.addEventListener("keydown",escape);
  panel.addEventListener("close",()=>{
    document.removeEventListener("keydown",escape);
    window.removeEventListener("hashchange",leave);
    if(active===entry)active=null;
    if(active||!entry.restore||!host.closest(".active")||host.classList.contains("off-topic"))return;
    // A delayed close event must not steal focus from someone already typing.
    const focused=document.activeElement;
    if(focused&&focused!==document.body&&!panel.contains(focused)&&focused!==trigger)return;
    const source=trigger?.isConnected?trigger:Array.from(host.querySelectorAll("[data-fund]")).find(el=>el.dataset.fund===cmd);
    const target=source||host.querySelector("[data-current-card] button")||host.querySelector("button");
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:"nearest",behavior:"instant"});
  },{once:true});
  panel.querySelector("button")?.focus({preventScroll:true});
  panel.scrollIntoView({block:"start",behavior:"instant"});
}
