import {termDetails} from "./fundTermsView.js";
import {historyReason,publicTerms} from "../fundTerms.js";
import {fresh} from "../discovery.js";
import {today,groups,indexed} from "../fundBook.js";
import {escHtml as h} from "../format.js";

const pct=v=>Number.isFinite(v)?v.toFixed(2)+"%":"—";
const yuan=v=>Number.isFinite(v)?"¥"+(v/100).toFixed(2):"—";
const option=(value,label,current)=>'<option value="'+h(String(value))+'" '+(current===value?"selected":"")+'>'+h(label)+'</option>';
const htmlButton=(action,label)=>'<button type="button" class="ctrl-btn" data-fund="'+h(action)+'">'+label+'</button>';
const measured=(s,n)=>s&&[s.total,s.drawdown,s.annual].every(Number.isFinite)&&s.drawdown<=0&&
  s.total>-100&&s.annual>-100&&Array.isArray(s.curve)&&s.curve.length===n&&s.curve[0]===100&&
  s.curve.every(x=>Number.isFinite(x)&&x>0)&&Math.abs(s.curve.at(-1)-100-s.total)<.011;

export function evidence(data,group,ranked,catalog,years,day=today()){
  const block=fresh(data?.day,day)?data?.comparison:null;
  const candidate=block?.groups?.[group]?.[years];
  const dates=candidate?.dates;
  const ready=Array.isArray(dates)&&dates.length>=2&&dates.length<=years*12+3&&
    dates.every((d,i)=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&(!i||d>dates[i-1]))&&
    Math.abs((Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000-365.2425*years)<=11&&
    fresh(dates.at(-1),day,7)&&dates.at(-1)<=data.day;
  const entries=ranked.map(item=>{
    const {row:r}=item;
    const ref=!r.partial&&r.group===group&&catalog.find(c=>c.code===r.code&&c.group===group);
    const info=ref&&!data?.errors?.some(e=>e.startsWith("comparison/"+r.code+"/"))&&block?.info?.[r.code];
    const ok=info&&fresh(info.day,day,7)&&info.day<=data.day;
    const stats=ready&&ok&&info.day>=dates.at(-1)&&candidate.rows?.[r.code];
    const statsOK=measured(stats,dates?.length);
    const snapshotTe=ok&&Number.isFinite(info.te)&&info.te>=0&&info.te<=100?info.te:null;
    const refTerms=ref&&publicTerms(r);
    const teConflict=!!(ok&&refTerms?.checked&&refTerms.day===info.day&&
      refTerms.checked>=data.day&&Number.isFinite(refTerms.te)&&snapshotTe!==null&&refTerms.te!==snapshotTe);
    const te=teConflict?refTerms.te:snapshotTe;
    const fee=ref&&Number.isFinite(ref.service)?+(ref.management+ref.custody+ref.service).toFixed(4):null;
    return {...item,listed:!!ref,te,snapshotTe,teConflict,fee,stamp:ok?info.day:null,stats:statsOK?stats:null,
      complete:!!(item.eligible&&indexed.includes(group)&&statsOK&&te!==null&&!teConflict)};
  });
  const verified=entries.filter(t=>t.complete);
  // Pareto screen, without arbitrary weights or treating unknowns as zeros.
  for(const item of verified){
    const scores=x=>[x.stats.total,x.stats.drawdown,-x.te,-x.cost];
    const base=scores(item);
    item.better=verified.find(other=>{
      const a=scores(other);
      return a.every((v,i)=>v>=base[i])&&a.some((v,i)=>v>base[i]);
    })?.row.code;
  }
  return {dates:ready?dates:[],entries,verified,shortlist:verified.filter(t=>!t.better)};
}

function graph(root,dates,entries,state){
  const usable=entries.filter(e=>e.stats);
  if(!usable.length)return;
  const requested=usable.find(e=>e.row.code===state.a);
  const a=requested||usable[0];
  const b=usable.find(e=>e.row.code===state.b&&e!==a)||usable.find(e=>e!==a);
  const selected=b?[a,b]:[a];
  const difference=!!b&&state.diff;
  const series=difference?[a.stats.curve.map((v,i)=>v-b.stats.curve[i])]:selected.map(e=>e.stats.curve);
  const values=series.flat();
  const top=Math.max(...values),bottom=Math.min(...values);
  const max=top+Math.max(1,(top-bottom)*.09),min=bottom-Math.max(1,(top-bottom)*.09);
  const x=i=>12+336*(Date.parse(dates[i])-Date.parse(dates[0]))/(Date.parse(dates.at(-1))-Date.parse(dates[0]));
  const y=v=>12+110*(max-v)/(max-min);
  const right=dates.length-1;
  const delta=b?Math.round((a.stats.total-b.stats.total)*100)/100:0;
  const message=b?(delta?`期末每 100 元，${h((delta>0?a:b).row.code)} 多 ${Math.abs(delta).toFixed(2)} 元。`:"期末金额相同。"):"";
  const notice=state.a&&!requested&&entries.some(e=>e.row.code===state.a)?
    '<small>'+h(state.a)+' 缺少这段历史，图中仅显示其他有完整数据的份额。</small>':"";
  root.innerHTML=notice+'<div class="fc-legend">'+selected.map((entry,i)=>
    '<label><i></i><select aria-label="走势对比第'+(i+1)+'只" data-line="'+i+'">'+
    usable.map(e=>option(e.row.code,e.row.code+" · "+e.row.name,entry.row.code)).join("")+'</select></label>').join("")+
    '</div>'+(b?'<div class="fc-name fc-mode"><small>'+message+'</small><button type="button" data-difference class="ctrl-btn">'+(difference?"看走势":"看差额")+'</button></div>':"")+
    '<div class="fc-read" aria-live="polite"></div>'+
    '<svg viewBox="0 0 360 144" role="img" aria-label="'+(difference?"第一只减第二只的金额差":"期初投入一百元，按共同净值日绘制的分红再投资走势")+'">'+
    '<path d="M12 '+y(difference?0:100)+' H348" stroke="currentColor" opacity=".35" stroke-dasharray="3 4"/>'+
    series.map((points,i)=>'<polyline class="fc-ink'+i+'" points="'+points.map((v,j)=>x(j).toFixed(2)+','+y(v).toFixed(2)).join(" ")+'" fill="none" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>').join("")+
    '<line data-guide-x y1="8" y2="126" stroke="currentColor" opacity=".45"/>'+
    series.map((_,i)=>'<circle r="3.7" class="fc-ink'+i+'"/>').join("")+
    '<text x="12" y="140">'+dates[0]+'</text><text x="348" y="140" text-anchor="end">'+dates.at(-1)+'</text></svg>'+
    '<input type="range" min="0" max="'+right+'" value="'+right+'" step="1" aria-label="查看指定净值日的模拟金额">';
  const slider=root.querySelector('input'),svg=root.querySelector("svg");
  function move(i){
    slider.value=i;
    const marker=svg.querySelector('line');
    marker.setAttribute("x1",x(i));marker.setAttribute("x2",x(i));
    svg.querySelectorAll("circle").forEach((c,j)=>{
      c.setAttribute("cx",x(i));c.setAttribute("cy",y(series[j][i]));
    });
    const read=root.querySelector(".fc-read");
    read.innerHTML='<span>'+dates[i]+'</span>'+(difference?
      '<b>第一只 − 第二只　'+(series[0][i]>0?"+":"")+series[0][i].toFixed(2)+' 元</b>':
      selected.map((e,j)=>'<b class="fc-ink'+j+'">¥'+e.stats.curve[i].toFixed(2)+'</b>').join(""));
    slider.setAttribute("aria-valuetext",read.innerText);
  }
  move(right);
  const toggle=root.querySelector("[data-difference]");
  if(toggle)toggle.onclick=()=>{
    state.diff=!difference;
    graph(root,dates,entries,state);
    root.querySelector("[data-difference]").focus({preventScroll:true});
  };
  slider.oninput=()=>move(+slider.value);
  function point(e){
    const box=svg.getBoundingClientRect(),px=(e.clientX-box.left)*360/box.width;
    move(dates.reduce((best,_,i)=>Math.abs(x(i)-px)<Math.abs(x(best)-px)?i:best,0));
  }
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);point(e);};
  svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId)||e.pointerType==="mouse")point(e);};
  root.querySelectorAll("select").forEach((el,i)=>el.onchange=()=>{
    if(i){state.a=el.value===a.row.code?b.row.code:a.row.code;state.b=el.value;}
    else {state.a=el.value;state.b=el.value===b?.row.code?a.row.code:b?.row.code;}
    graph(root,dates,entries,state);
  });
}
function renderRows(entries,book,comparable,years){
  return entries.map(e=>{
    const {row:r,stats:s,fee,te}=e;
    const idx=book.rows.indexOf(r);
    const personal=r.profile||{};
    const line=(label,val)=>`<div><small>${label}</small><b>${val}</b></div>`;
    const code=/^\d{6}$/.test(r.code)?r.code:"";
    const flag=idx<0?"公开样本":r.amount?"已持有":"我的候选";
    let mark=e.eligible?"费用可比":flag;
    if(e.complete)mark=!comparable?"资料已核":e.better?"可对照 "+h(e.better):"通过初筛";
    const trial=e.cost==null&&e.reference;
    const cost=Number.isFinite(e.cost)&&!r.partial?yuan(e.cost):trial?yuan(trial.cost):"无匹配费率";
    const terms=publicTerms(r);
    return `<article class="fc-item">
      <div class="fc-name"><b>${h(r.name)}</b><small>${mark}</small></div>
      <small>${h(r.code||"缺代码")} · ${e.stamp?"净值 "+e.stamp:terms?"存档净值 "+terms.day:"无同期净值"}${r.focus?" · 重点":""}${idx>=0&&flag!==mark?" · "+flag:""}</small>
      <div class="fc-grid">${line("累计回报",pct(s?.total))}${line("年化回报",pct(s?.annual))}${line("最大回撤",pct(s?.drawdown))}
      ${line(te==null&&terms?.te!=null?"存档跟踪误差":"年化跟踪误差",terms?.group==="pure"?"不适用":terms&&te==null&&terms.te==null?"还未披露":pct(te??terms?.te))}${line(terms?.firstYear?"首年费率":Number.isFinite(personal.annual)?"记录年费":"公开年费",pct(personal.annual??fee))}${line(trial?"原费率示例":"预计总费用",cost)}</div>
      <small>${e.eligible?(r.status==="capped"?"今日限额 "+yuan(r.limit)+" · ":"今日已核实可购 · "):""}${s?"":historyReason(r,years)+"。"}${e.reasons.length?e.reasons.join(" · "):"费用资料已核对"}${Number.isFinite(personal.error)?" · 记录误差 "+pct(personal.error):""}${Number.isFinite(personal.scale)?" · 规模 "+personal.scale+" 亿":""}</small>
      ${!s&&terms?termDetails(r):""}
      ${e.teConflict?`<small>同日快照 ${pct(e.snapshotTe)}，资料页 ${pct(e.te)}。数值存在差异，不参与综合排序。</small>`:""}
      ${trial?`<small>按申购原费率 ${pct(trial.buy)} 试算，未计渠道折扣，不参与筛选。</small>`:""}
      <div class="fc-foot">${code?`<a href="https://fund.eastmoney.com/${code}.html" target="_blank" rel="noopener noreferrer">核对资料 ↗</a>`:""}
        ${e.listed?htmlButton("check:"+code,"定投前检查")+htmlButton("compound:"+code,"看持仓"):""}${htmlButton(idx<0?"sample:"+code:"edit:"+idx,idx<0?"加入核对":"核对申购与费用")}</div>
    </article>`;
  }).join("");
}

export function drawComparison(root,data,ranked,group,catalog,book,state){
  const years=state.years;
  const {dates,entries,verified,shortlist}=evidence(data,group,ranked,catalog,years);
  const held=entries.filter(e=>e.row.amount>0);
  const withStats=entries.filter(e=>e.stats);
  const eligible=entries.filter(e=>e.eligible);
  const qualify=verified.length>1?
    `有 ${verified.length} 只符合本次金额、费用和资料要求。优先核对 ${shortlist.map(e=>h(e.row.code)).join("、")}。`:
    verified.length===1?"只有一个份额通过可购和资料核对，暂不判断优劣。":
    "暂时没有可执行的比较结果。请先核对今日可购额度和实际费用。";
  const info=indexed.includes(group)?qualify:"不同资产的期限和风险需单独判断，这里仅作并列展示。";
  const feeGap=eligible.length>1?`按本次金额与持有期估算，费用最高与最低相差 ${yuan(eligible.at(-1).cost-eligible[0].cost)}。`:"";
  const selector=(name,label,active)=>`<button type="button" data-fc="${name}" aria-pressed="${active}">${label}</button>`;
  const rows=entries.filter(e=>state.filter==="held"?e.row.amount>0:state.filter==="ready"?e.complete:true);
  const sortKey=state.sort;
  if(sortKey!=="cost"){
    const score=e=>sortKey==="te"?(Number.isFinite(e.te)?-e.te:-Infinity):e.stats?.[sortKey]??-Infinity;
    rows.sort((a,b)=>score(b)-score(a));
  }
  const unavailable=[state.a,state.b].filter(code=>code&&rows.some(e=>e.row.code===code&&!e.stats));
  const description=dates.length?`${dates[0]} 至 ${dates.at(-1)} · ${withStats.length} 只区间可比`:
    "这一时段暂无完整数据，可切换年限或核对来源。";
  root.innerHTML=`<div class="fc-horizon">${[1,3,5].map(n=>selector(String(n),n+" 年",n===years)).join("")}</div>
    <div class="fc-overview"><b>${groups[group][0]} · ${held.length?"已持有 "+held.length+" 只":"公开对照"}</b>
    <small>${description}</small>
    ${held.length>1&&indexed.includes(group)?`<p>同一方向合计 ${yuan(held.reduce((a,e)=>a+e.row.amount,0))}。先比较新增资金走哪只，已有份额另核对赎回费。</p>`:""}
    <p>${info}${feeGap}</p></div>
    <div class="fc-tools"><div class="fc-horizon">${selector("all","全部",state.filter==="all")}${selector("held","持有 "+held.length,state.filter==="held")}${selector("ready","已核 "+verified.length,state.filter==="ready")}</div>
    <select aria-label="比较顺序" data-fc-sort>${[["cost","费用优先"],["total","回报较高"],["drawdown","回撤较小"],["te","跟踪误差较小"]].map(([v,t])=>option(v,t,state.sort)).join("")}</select></div>
    ${unavailable.length?`<div class="fc-chart" data-missing-series><strong>${unavailable.map(h).join("、")} 暂无完整的 ${years} 年走势</strong>
      <p>切换年限或核对下方资料。数据补齐前不显示这组对比。</p>
      ${rows.some(e=>e.stats)?'<button type="button" data-other-series class="ctrl-btn">看其他有数据的份额</button>':""}</div>`:
      rows.some(e=>e.stats)?'<div class="fc-chart"><b>同一天投入 100 元</b><div data-fc-chart></div></div>':""}
    <div class="fc-cards">${renderRows(rows,book,verified.length>1,years)||'<p>没有匹配的份额。切回“全部”可核对申购状态与资料。</p>'}</div>
    <div class="fc-method"><small>数据来自天天基金净值与份额资料。按人民币净值计算，分红再投入，回撤用每日数据，图表取各月共同净值日。历史回报已计运作费，未扣个人申赎费。跟踪误差为来源列示的年化值，统计区间未明，切换年限时保持不变。</small>
    <small>初筛只含今日核实可购、额度足够、费用和指标齐全的同指数份额。若另一份额的预计费用、回撤和跟踪误差都不高，回报不低，并且至少一项更好，会标出对照代码。差异可能很小，历史优势不代表未来收益。</small></div>`;
  const chart=root.querySelector("[data-fc-chart]");
  if(chart)graph(chart,dates,rows,state);
  const redraw=()=>drawComparison(root,data,ranked,group,catalog,book,state);
  const other=root.querySelector("[data-other-series]");
  if(other)other.onclick=()=>{state.a=state.b=null;redraw();root.querySelector("[data-line]")?.focus();};
  root.querySelectorAll("[data-fc]").forEach(b=>b.onclick=()=>{
    const key=b.dataset.fc;
    if(+key)state.years=+key;
    else {state.filter=key;state.a=state.b=null;}
    redraw();
    root.querySelector('[data-fc="'+key+'"]').focus({preventScroll:true});
  });
  root.querySelector("[data-fc-sort]").onchange=e=>{
    state.sort=e.target.value;redraw();
    root.querySelector("[data-fc-sort]").focus({preventScroll:true});
  };
}
