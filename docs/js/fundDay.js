// Trading dates use Beijing time even when the device is in another timezone.
const dayMs=86400000,offset=8*3600000;
export const today=()=>new Date(Date.now()+offset).toISOString().slice(0,10);
export const untilFundMidnight=now=>dayMs-((now+offset)%dayMs+dayMs)%dayMs;

// Share a single wake-up. Returning from sleep or the back/forward cache can skip midnight.
let clock;
export function watchFundDay(listener,panel){
  if(!clock)clock=createClock(window,document);
  return clock.subscribe(listener,panel);
}

export function createClock(win,doc,now=()=>Date.now()){
  const events=new EventTarget();
  let day,timer,count=0;
  function check(){
    const time=now(),next=Math.floor((time+offset)/dayMs);
    if(count===0)return;
    win.clearTimeout(timer);
    timer=win.setTimeout(check,untilFundMidnight(time)+25);
    if(day===next)return;
    day=next;
    events.dispatchEvent(new Event("change"));
  }
  function subscribe(listener,panel){
    let active=true;
    const tick=()=>{if(!panel||panel.open)listener();};
    if(++count===1){
      win.addEventListener("pageshow",check);
      win.addEventListener("focus",check);
      doc.addEventListener("visibilitychange",check);
      day=Math.floor((now()+offset)/dayMs);
      check();
    }
    events.addEventListener("change",tick);
    function stop(){
      if(!active)return;
      active=false;
      panel?.removeEventListener("close",stop);
      events.removeEventListener("change",tick);
      if(--count)return;
      win.clearTimeout(timer);
      win.removeEventListener("pageshow",check);
      win.removeEventListener("focus",check);
      doc.removeEventListener("visibilitychange",check);
    }
    panel?.addEventListener("close",stop,{once:true});
    return stop;
  }
  return {subscribe};
}
