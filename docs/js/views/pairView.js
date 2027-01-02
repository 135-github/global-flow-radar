import {escHtml as h} from "../format.js";
import {groups,availability,states,summary} from "../fundBook.js";
import {inspectPath,rollingYear,commonDays} from "../fundPair.js";
import {replay} from "../journey.js";
import {money,signed,percent} from "./fundResearchView.js";
import {historyReason,illustration,publicTerms} from "../fundTerms.js";
import {compareFunds} from "../fundResearch.js";
import {evidence} from "./shareCompare.js";

const pct=v=>Number.isFinite(v)?v.toFixed(2)+"%":"—";
const note=(label,value)=>`<small>${label}　${value}</small>`;
const option=(key,text,selected)=>`<option value="${key}" ${key===selected?"selected":""}>${h(text)}</option>`;
const choice=(attr,v,label,on)=>`<button type="button" data-fj-${attr}="${v}" aria-pressed="${on}">${label}</button>`;

function recovery(e){
  if(!e.history)return "—";
  const d=e.history.deepest;
  return !d?"无回撤":d.days===null?"期末未恢复":d.days+" 天";
}

function chart(state,pair){
  const valid=pair.filter(e=>e.history);
  const shared=commonDays(valid.map(e=>e.history));
  const diff=valid.length===2&&state.mode==="diff";
  const rows=diff?shared.map(([a,b])=>[{date:a.date,t:a.t,diff:a.growth-b.growth}]):shared;
  if(rows.length<2)return `<p class="fj-risk">${state.loading||state.dailyLoading?"正在核对每日净值…":"暂缺可核对的逐日净值。可缩短年限，或换一只基金。"}${pair.some(e=>e.stats)?"下表保留已核对的区间指标。":""}</p>`;
  const mode=diff?"diff":state.mode==="depth"?"depth":"growth";
  const unit=diff?"元":"%";
  const colors=diff?["fp-a"]:valid.map(e=>e===pair[0]?"fp-a":"fp-b");
  const points=rows.flat().map(p=>p[mode]);
  const max=Math.max(0,...points),min=Math.min(0,...points);
  const pad=Math.max(.1,(max-min)*.08);
  const x=p=>100*(p.t-rows[0][0].t)/(rows.at(-1)[0].t-rows[0][0].t);
  const y=v=>100*(max+pad-v)/(max-min+2*pad);
  const line=j=>rows.map((r,i)=>(i?"L":"M")+x(r[j]).toFixed(3)+" "+y(r[j][mode]).toFixed(3)).join("");
  const last=rows.length-1;
  const selected=rows.findIndex(r=>r[0].date===state.cursor);
  const initial=selected<0?last:selected;
  state.trace={rows,x,y,valid,initial,mode};
  return `<div class="fp-chart">
    <div class="fp-bar"><div class="fp-mode">${choice("mode","growth","总回报",mode==="growth")}${choice("mode","depth","回撤",mode==="depth")}${valid.length===2?choice("mode","diff","差额",diff):""}</div>
      <time data-fp-date></time></div>
    <div class="fp-figures">${diff?`<b class="fp-a">${valid[0].row.code} − ${valid[1].row.code}　<span data-fp-value></span></b>`:valid.map((e,j)=>`<b class="${colors[j]}">${e.row.code} <span data-fp-value></span></b>`).join("")}</div>
    <div class="fp-screen">
      <div class="fp-axis">${[max,(max+min)/2,min].map(v=>`<span style="top:${y(v)}%">${v.toFixed(diff?2:1)}${unit}</span>`).join("")}</div>
      <div class="fp-plot" data-fp-plot>
        <svg viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none">
        ${[max,(max+min)/2,min,0].map(v=>`<path class="fp-grid" d="M0 ${y(v)}H100"/>`).join("")}
        ${colors.map((_,j)=>`<path class="${colors[j]}" d="${line(j)}"/>`).join("")}
        </svg>
        <i data-fp-guide></i>${colors.map(c=>`<i class="${c}" data-fp-point></i>`).join("")}
      </div>
    </div>
    <div class="fp-dates"><small>${rows[0][0].date}</small><small>${rows[last][0].date}</small></div>
    <div class="fp-controls"><button data-fp-step="-1" aria-label="上一交易样本">‹</button>
      <input data-fp-seek type="range" aria-label="逐日查值" min="0" max="${last}" value="${initial}">
      <button data-fp-step="1" aria-label="下一交易样本">›</button></div>
    <small>${valid.length<pair.length?"仅能核对 "+valid[0].row.code+" 的曲线，另一只未替换。":rows.length+" 个"+(valid.length===2?"共同":"")+"净值日 · 拖图或用方向键逐日查看"}${mode==="depth"?"。回撤从各自区间内的前期高点计算。":diff?"。期初各投 100 元，正值表示左侧多，负值表示右侧多，不计申赎费。":""}</small>
  </div>`;
}

export function bindTrace(body,state){
  const decision=body.querySelector("[data-fp-decision]");
  if(decision)decision.ontoggle=()=>{if(decision.isConnected)state.decision=decision.open;};
  const plot=body.querySelector("[data-fp-plot]");
  if(!plot)return;
  const {rows,x,y,valid,initial,mode}=state.trace;
  const format=v=>mode==="diff"?(v>=.005?"+":"")+(Math.abs(v)<.005?0:v).toFixed(2)+" 元":pct(v);
  const seek=body.querySelector("[data-fp-seek]"),date=body.querySelector("[data-fp-date]");
  const guide=body.querySelector("[data-fp-guide]"),points=body.querySelectorAll("[data-fp-point]");
  const values=body.querySelectorAll("[data-fp-value]"),steps=body.querySelectorAll("[data-fp-step]");
  function show(i){
    const sample=rows[i];
    state.cursor=date.textContent=sample[0].date;
    seek.value=i;
    guide.style.left=x(sample[0])+"%";
    sample.forEach((p,j)=>{
      const v=p[mode];
      values[j].textContent=format(v);
      points[j].style.left=guide.style.left;
      points[j].style.top=y(v)+"%";
    });
    seek.setAttribute("aria-valuetext",state.cursor+" "+sample.map((p,j)=>(mode==="diff"?"差额":valid[j].row.code)+" "+format(p[mode])).join("，"));
    steps[0].disabled=!i;
    steps[1].disabled=i===rows.length-1;
  }
  function seekAt(e){
    const box=plot.getBoundingClientRect(),target=100*(e.clientX-box.left)/box.width;
    let l=0,r=rows.length-1;
    while(l<r){
      const m=(l+r)>>1;
      if(x(rows[m][0])<target)l=m+1;
      else r=m;
    }
    const i=l&&target-x(rows[l-1][0])<x(rows[l][0])-target?l-1:l;
    if(i!==seek.valueAsNumber)show(i);
  }
  plot.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    plot.setPointerCapture(e.pointerId);
    seekAt(e);
  };
  plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))seekAt(e);};
  seek.oninput=()=>show(seek.valueAsNumber);
  for(const b of steps)b.onclick=()=>show(seek.valueAsNumber+Number(b.dataset.fpStep));
  show(initial);
}

export function compare(state){
  const {catalog,book,ctx,fund,years,guide}=state;
  const {group,code}=fund;
  const {overlap,held,total}=summary(book.rows);
  const holding=r=>held.find(x=>!x.partial&&x.group===r.group&&x.code===r.code);
  const lanes=[...new Set(catalog.map(f=>f.group))];
  const rated=compareFunds(book.rows,group,10000,years*12,ctx.day);
  const samples=catalog.filter(f=>f.group===group).map(row=>({
    reference:illustration(row,10000,years*12),...rated.find(r=>r.row.code===row.code),row
  }));
  const {entries,dates}=evidence(ctx.data,group,samples,catalog,years,ctx.day);
  entries.sort((a,b)=>(holding(b.row)?.amount||0)-(holding(a.row)?.amount||0));
  const primary=entries.find(e=>e.row.code===code);
  const peer=entries.find(e=>e.row.code===state.peer&&e!==primary)||entries.find(e=>e!==primary);
  state.peer=peer?.row.code;
  const pair=[primary,peer].filter(Boolean);
  for(const e of pair){
    e.sim=replay(dates,e.stats?.curve,guide.budget);
    e.history=inspectPath(ctx.data?.comparison?.daily?.[e.row.code],dates,e.stats);
    e.year=rollingYear(dates,e.stats?.curve);
  }
  const both=pair.length===2;
  const row=(label,fn)=>`<tr><th scope="row">${label}</th>${pair.map(e=>`<td>${fn(e)}</td>`).join("")}</tr>`;
  const sim=pair.find(e=>e.sim)?.sim;
  const mine=overlap.find(r=>r.key===group);
  function card({row:r},j){
    const saved=book.rows.find(x=>x.code===r.code&&x.group===group&&!x.partial);
    const status=saved?availability(saved,ctx.day):"unknown";
    const flag=status==="capped"?"限额 ¥"+money(saved.limit):status==="unknown"?"":states[status];
    return `<div class="fp-card ${j?"fp-b":"fp-a"}">
      <select data-fj-side="${j}" aria-label="${j?"对照":"研究"}份额">${entries.map(e=>option(e.row.code,e.row.code+" · "+e.row.name,r.code)).join("")}</select>
      <b>${h(r.name)}</b>
      <small>${holding(r)?"持有 ¥"+money(holding(r).amount):"未记录持有"}　<strong>${flag}</strong></small></div>`;
  }
  const selection=evidence(ctx.data,group,pair,catalog,years,ctx.day);
  const result=both&&selection.verified.length===2?
    selection.shortlist.length===1?"仅在这组历史比较中，"+selection.shortlist[0].row.code+" 四项均不差，至少一项更好。":"各项互有取舍或相同，暂不选出唯一份额。":
    !both?"只有一个样本，无法判断相对优劣。":"证据或申购条件不足，暂不选优。";
  const explain=e=>[
    ...(e.reasons||["未核实申购与费用"]),
    ...(!e.stats?[historyReason(e.row,years)]:[]),
    ...(e.te==null?[group==="pure"?"主动纯债不适用跟踪误差":publicTerms(e.row)?.te==null?"资料页还未披露跟踪误差":"未取得同期跟踪误差"]:[]),
    ...(e.teConflict?["来源数值不一致，排除排序"]:[])
  ].join("、")||"四项资料与申购条件已核对";
  const decision=`<details data-fp-decision ${state.decision?"open":""}>
    <summary>已有持仓怎么处理 · 下一笔怎么选</summary>
    <p><b>已有持仓</b>　${mine?"同方向有 "+mine.items.length+" 笔。先合看占比，分别查持有期和赎回费，不能仅凭重叠决定卖出。":"未发现该方向多笔可确认的持仓。"}已有份额保留原记录。</p>
    <p><b>下一笔</b>　按单次 100 元、持有 ${years} 年，核对可购条件后比较费用、跟踪误差、最大回撤与总回报。${result}</p>
    ${pair.map(e=>`<p><b>${e.row.code}</b>　${holding(e.row)?"已持有 ¥"+money(holding(e.row).amount):"未记录持有"} · ${e.cost!=null?"估算费用 ¥"+money(e.cost):e.reference?"按原费率约 ¥"+money(e.reference.cost):"无对应费率档位"}<br><small>${h(explain(e))}</small></p>`).join("")}
    <small>费用按本机资料估算。原费率示例不含渠道折扣，不参与排名。假设资产不变。历史净值已扣运作费，不再重复扣减。请在交易页核对费率和剩余额度。</small>
  </details>`;
  const rows=`<table class="fp-metrics"><thead><tr><th scope="col">对照项目</th>${pair.map((e,j)=>`<th scope="col" class="${j?"fp-b":"fp-a"}">${e.row.code}</th>`).join("")}</tr></thead>
    <tbody>
    ${row("年运作费",e=>pct(e.fee)+(publicTerms(e.row)?.firstYear?"（首年）":""))}
    ${row("跟踪误差",e=>group==="pure"?"不适用":e.teConflict?`${pct(e.te)}（快照 ${pct(e.snapshotTe)}）`:e.te==null&&publicTerms(e.row)?.te==null?"还未披露":pct(e.te))}
    ${row("最大回撤",e=>pct(e.stats?.drawdown))}
    ${row("低点至恢复",recovery)}
    ${row("区间总回报",e=>pct(e.stats?.total))}
    ${row("年化回报",e=>pct(e.stats?.annual))}
    ${row("月投盈亏 / 元",e=>e.sim?signed(e.sim.profit):"—")}
    ${row("滚动一年最低",e=>pct(e.year?.low))}
    ${row("滚动一年最高",e=>pct(e.year?.high))}
    ${row("正回报 / 样本",e=>e.year?e.year.positive+" / "+e.year.count:"—")}
    </tbody></table>`;
  return `<div class="fp">
    <div class="fp-top"><select data-fj-group aria-label="比较方向">${lanes.map(g=>option(g,groups[g][0],group)).join("")}</select>
    <div class="fp-mode">${[1,3,5].map(y=>choice("years",y,y+" 年",years===y)).join("")}</div></div>
    ${overlap.length?`<div class="fp-chips">${overlap.filter(r=>lanes.includes(r.key)).map(r=>choice("group-jump",r.key,groups[r.key][0]+" · "+r.items.length+" 只",r.key===group)).join("")}</div>`:""}
    ${mine?`<p>该指数合计 ¥${money(mine.amount)}，占持仓 ${percent(mine.amount,total)}。可直接切换份额。</p>`:""}
    <div class="fp-pair">${card(primary,0)}${both?`<button data-fj-swap aria-label="交换两只基金">⇄</button>${card(peer,1)}`:""}</div>
    <small>${both?"左列为研究份额。":"该方向仅有一个样本。"}申购状态以本机今日核对为准。</small>
    ${decision}
    <div class="fp-gridbox"><section>${chart(state,pair)}</section>
    <section>${rows}
    ${sim?note("月投假设",guide.budget+" 元 × "+sim.count+" 期，投入 ¥"+money(sim.paid)):""}
    ${pair.map(e=>{
      const d=e.history?.deepest;
      return d?note(e.row.code,d.peak+" 高点 → "+d.low+" 低点 → "+(d.recovered?d.recovered+" 恢复":"期末未恢复")):"";
    }).join("")}</section></div>
    <div class="fj-actions">${pair.map(e=>`<button data-fj-go="check:${e.row.code}">核对 ${e.row.code} 额度</button>`).join("")}</div>
    <div class="fj-actions"><button data-fj-tab="0">查估值和持仓</button><button data-fj-tab="2">算下一笔</button><button data-fj-tab="3">记录 ${code}</button></div>
    ${entries.length>2?`<details><summary>同方向全部 ${entries.length} 只 · 切换研究份额</summary>
      ${entries.map(e=>choice("pick",e.row.code,h(e.row.name)+" · "+e.row.code+(holding(e.row)?"　已持有":"")+"　运作费 "+pct(e.fee),e===primary)).join("")}</details>`:""}
    <details><summary>这些数怎么算</summary>
      <p>${dates.length?h(dates[0])+" 至 "+h(dates.at(-1)):"无可比区间"}。净值回报按分红再投资计算。运作费为资料中的管理、托管和销售服务费之和，已体现在净值里。跟踪误差为来源披露值，不随所选年限重算。缺值显示为 — 。</p>
      <p>最大回撤采用区间内逐日净值，从最深跌幅的低点起，数到首次恢复原高点的自然日。两只同图只标共同净值日。滚动一年取间隔 12 个月的月度共同样本，剔除与 365 天相差超过 11 天的窗口。窗口可能重叠，正回报次数不能预测未来。</p>
      <p>假设每月最后一个共同样本日投入同样金额，末月只估值。按抽样净值估算，未扣申赎费，未模拟限购。可到算投入调整预算。请以销售平台实际交易页为准。</p>
    </details></div>`;
}
