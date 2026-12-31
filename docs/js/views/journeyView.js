import {escHtml as h} from "../format.js";
import {groups,availability,states,today,summary} from "../fundBook.js";
import {sleeves,strategies} from "../fundGuide.js";
import {loadDiscovery,loadDailyStock} from "../data.js";
import {research,valuationReadout} from "../discovery.js";
import {researchContext,indexPosition,reviewFund,checkPlan} from "../fundCheck.js";
import {ledger} from "../compound.js";
import {replay,stressPlan,observe,checkpoints} from "../journey.js";
import {placeTool} from "./fundShelf.js";
import {money,signed,percent} from "./fundResearchView.js";
import {evidence} from "./shareCompare.js";

const tabs=["看方向","比基金","算投入","做复盘"];
const pct=n=>Number.isFinite(n)?n.toFixed(2)+"%":"待核";
const option=(k,v,current)=>`<option value="${h(String(k))}" ${k===current?"selected":""}>${h(v)}</option>`;
const jump=(cmd,text)=>`<button type="button" data-fj-go="${h(cmd)}">${h(text)} →</button>`;
const metric=(text,value)=>`<span><small>${text}</small><strong>${value}</strong></span>`;
const nav=(index,text)=>`<button type="button" data-fj-tab="${index}">${text}</button>`;
const rank=(label,n)=>`<div class="fj-rank">${label}<i><i style="width:${n}%"></i></i><b>${pct(n)}</b></div>`;
const flag=(f,book)=>{
  const r=book.rows.find(r=>r.code===f.code&&f.group===r.group);
  const status=r?availability(r):"unknown";
  return status==="capped"?"限额 ¥"+money(r.limit):states[status];
};

function directions({catalog,book,ctx,fund}){
  const list=[...new Set(catalog.map(f=>f.group))];
  const s=summary(book.rows);
  const held=g=>s.held.filter(r=>r.group===g).reduce((n,r)=>n+r.amount,0);
  list.sort((a,b)=>held(b)-held(a));
  const group=fund.group;
  const asset=catalog.find(r=>r.group===group&&research[r.code]);
  const topic=asset&&research[asset.code];
  const m=indexPosition(ctx.data,group,ctx.day);
  const info=reviewFund(fund,book.rows,ctx);
  const rows=info.evidence.slice().sort((a,b)=>Number(!!b.company?.combined)-Number(!!a.company?.combined)||b.weight-a.weight);
  return `<div class="fj-columns">
    <section><h3>我的方向</h3><small>按持有金额排列 · 选择一项查看依据</small>
    <div class="fj-lanes">${list.map(g=>{
      const market=indexPosition(ctx.data,g,ctx.day);
      return `<button data-fj-lane="${g}" aria-pressed="${group===g}"><b>${groups[g][0]}</b><span>${held(g)?"¥"+money(held(g)):"未持有"}</span><small>${market?.level||"指数估值待核"}</small></button>`;
    }).join("")}</div>
    ${s.overlap.length?`<p>${s.overlap.length} 个指数各持有多只基金。先比较同方向的份额。</p>${jump("compare:"+s.overlap[0].key,"核对重复持仓")}`:""}
    ${s.held.some(r=>!list.includes(r.group))?"<p>这里只列出有样本基金的方向，完整资产见持仓明细。</p>":""}</section>
    <section><small>研究方向　/　${groups[group][0]}</small><h3>${h(topic?.[1]||groups[group][0])}</h3>
    <p>${h(topic?.[2]||"查看披露的底层资产、跟踪偏差和费用。")}</p>
    <div class="fj-risk">${h(topic?.[3]||"若持仓结构或跟踪目标变化，需要重新核对。")}</div>
    <h4>现在的价格如何</h4>
    ${m?`<b>${m.level}</b>${rank("市盈率分位",m.peRank)}${rank("市净率分位",m.pbRank)}
      <small>${h(m.start)} 至 ${h(m.end)} · ${m.samples} 次采样。分位越高，估值在自身历史中越靠上。两项均在底部或顶部 20% 才标为偏低或偏高。</small>`:
      "<p>缺少同一指数的可比估值，不用其他指数替代。债券或黄金请查看底层资产与波动。</p>"}
    <h4>通过哪只基金参与</h4>
    ${selector(catalog,book,fund)}
    ${rows.length?`<p>截至 ${h(info.pos.day)}，已披露部分覆盖 ${pct(info.pos.cover)}。其中 ${info.assessed.length} 家能核对财报，${info.dividend.length} 家同时通过经营与分红筛选。</p>
      ${rows.slice(0,5).map(r=>{
        const c=r.company,v=c&&valuationReadout(c);
        return `<details><summary>${h(r.name)} · ${pct(r.weight)}<small>${c?.combined?"经营、分红与估值均达标":c?.quality?"经营达标":c?.qualityReady?"经营待复核":"财报待核"}</small></summary>
        <p>${h(c?.reasons?.[0]||c?.card?.risk||"暂缺可比经营资料。")} ${v?h(v.label):"暂无同行估值对照。"}</p></details>`;
      }).join("")}`:"<p>当前无足够的可比企业资料，请核对产品披露。</p>"}
    <div class="fj-actions">${nav(1,"比较同方向基金 →")}${jump("compound:"+fund.code,"查底层持仓")}</div>
    </section></div>`;
}

function selector(catalog,book,fund){
  return `<label>研究份额<select data-fj-code>${catalog.filter(f=>f.group===fund.group).map(f=>option(f.code,f.code+" · "+f.name,fund.code)).join("")}</select></label>
    <small>销售平台当日状态 · ${flag(fund,book)}。请在交易页按代码核实限购、费率与可售状态。</small>`;
}

function compare({catalog,book,ctx,fund,years,guide}){
  const {group,code}=fund;
  const samples=catalog.filter(f=>f.group===group).map(row=>({row}));
  const {entries,dates}=evidence(ctx.data,group,samples,catalog,years,ctx.day);
  const examples=entries.map(e=>({...e,sim:replay(dates,e.stats?.curve,guide.budget)}));
  const held=new Set(book.rows.filter(r=>r.amount>0).map(r=>r.code));
  examples.sort((a,b)=>Number(held.has(b.row.code))-Number(held.has(a.row.code)));
  const first=examples.find(e=>e.sim)?.sim;
  return `<h3>${groups[group][0]} · 同期对照</h3>
    <div class="fj-actions">${nav(0,"换方向")}${[1,3,5].map(y=>`<button data-fj-years="${y}" aria-pressed="${years===y}">${y} 年</button>`).join("")}</div>
    <p>${first?`${h(dates[0])} 至 ${h(dates.at(-1))} · 每月 ${guide.budget} 元，共 ${first.count} 次，合计 ¥${money(first.paid)}。`:"暂无可比区间。可缩短年限或切换方向。"} 先列持有份额，不按收益排名。</p>
    <div class="fj-actions">${jump("check:"+code,"核对 "+code+" 当日额度")}${nav(2,"算下一笔")}</div>
    <div class="fj-cards">${examples.map(({row:r,te,fee,stats,sim})=>`
      <button data-fj-pick="${r.code}" aria-pressed="${r.code===code}">
      <small>${r.code} · ${held.has(r.code)?"已持有 · ":""}${flag(r,book)}</small><b>${h(r.name)}</b>
      <div class="fj-stats">${metric("年运作费",pct(fee))}${metric("跟踪误差",pct(te))}${metric("最大回撤",pct(stats?.drawdown))}
      ${metric("总回报",pct(stats?.total))}${metric("年化",pct(stats?.annual))}${metric("月投盈亏",sim?signed(sim.profit):"—")}</div></button>`).join("")}</div>
    <p>净值回报已计入运作费用。按每月最后一个共同样本点等额投入，终月只估值，采用分红再投资口径的抽样曲线估算。未扣申赎费，未模拟限购。缺少数据会留空。</p>
    <div class="fj-actions">${nav(0,"返回方向")}${nav(3,"记录观察")}</div>`;
}

function allocation(state){
  const {guide,shocks}=state;
  return `<h3>用新增资金补差</h3>
    <div class="fj-actions">${strategies.map((p,i)=>`<button data-fj-choice="${i}" aria-pressed="${guide.choice===i}">${p.title}</button>`).join("")}</div>
    <p>${strategies[guide.choice].note} 请先扣除在途资金和已安排的定投。</p>
    <label>本次新增预算（整元）<input type="number" data-fj-budget inputmode="numeric" min="1" max="100000000" value="${guide.budget}"></label>
    <div data-fj-money aria-live="polite">${calculation(state)}</div>
    <details><summary>调整压力测试 · 各方向涨跌幅</summary>
    <div class="fj-cards">${sleeves.map((s,i)=>`<label>${s.label}（%）<input data-fj-change="${i}" type="number" min="-100" max="100" step="any" value="${shocks[i]}"></label>`).join("")}</div>
    <small>可在 −100 至 100 之间调整。假设各类资产同时变化，暂留资金按不涨不跌处理。</small></details>
    <div class="fj-actions">${jump("check","选择份额与核对额度")}${nav(3,"记录观察")}</div>`;
}

function calculation({book,guide,shocks}){
  const plan=checkPlan(book,guide);
  if(!plan)return "<p>预算请输入 1 至 1 亿之间的整数。</p>";
  if(plan.outside)return `<p>有 ¥${money(plan.outside)} 不属于这五个方向，先核对分类，再分配。</p>${jump("growth","复利试算")}`;
  const stress=stressPlan(plan,shocks);
  return `<div class="fj-stats fj-summary">${metric("本次预算","¥"+money(guide.budget*100))}${metric("已核可投","¥"+money(plan.placed))}${metric("暂留","¥"+money(plan.held))}</div>
    ${plan.lines.map(l=>`<div class="fj-line"><b>${l.label}<small>${percent(l.value,plan.total)} → 目标 ${l.weight}%</small></b>
    <span>计划 ¥${l.add}<small>可投 ¥${money(l.today)}</small></span>
    <span>${l.reason}<small>${l.row?.code||""}</small></span></div>`).join("")}
    <small>试算只用已设置的份额。未核实或超过当日额度的资金暂留。试算不会修改已保存的方案或下单。</small>
    <h4>假设市场同时波动</h4>
    ${stress?`<div class="fj-risk">原持仓变动 ${signed(stress.now)} 元，按已核金额投入后变动 ${signed(stress.after)} 元。压力情景下合计 ¥${money(stress.total+stress.after)}。<small>${sleeves.map((s,i)=>s.label+" "+shocks[i]+"%").join("　")}</small></div>`:"请检查各项涨跌幅。"}`;
}

function journal({book,fund,ctx,guide,reason,risk}){
  const r=ledger(book.events);
  const notes=book.journal||[];
  return `<div class="fj-columns"><section>
    <h3>记下今天的判断</h3><b>${h(fund.name)} · ${fund.code}</b>
    <p>${strategies[guide.choice].title}试算 · 预算 ¥${guide.budget} · ${flag(fund,book)}</p>
    <label>为什么值得观察<textarea rows="2" maxlength="160" data-fj-note="reason" placeholder="例如，经营现金能否持续覆盖分红">${h(reason)}</textarea></label>
    <label>什么变化会让我重新考虑<textarea rows="2" maxlength="160" data-fj-note="risk" placeholder="例如，盈利下滑且负债继续增加">${h(risk)}</textarea></label>
    <div class="fj-actions"><button data-fj-save>存到本机</button>${nav(1,"换基金")}</div>
    <p>每天每只基金一条。仅记录观察，不写入交易。</p>
    <h4>我的实际复利</h4>
    <div class="fj-stats">${metric("市值记录",r.points.length+" 次")}${metric("区间盈亏",r.points.length>1?signed(r.end.profit):"—")}${metric("年化 XIRR",r.rate==null?"—":pct(r.rate))}</div>
    <p>${h(r.notice||r.reason||"按已记录的市值和现金流计算。")}${r.pending?"，另有 "+r.pending+" 笔待结算":""}</p>
    <div class="fj-actions">${jump("record","记一笔")}${jump("compound:report","复利月报")}</div>
    </section><section><h3>观察记录 · ${notes.length}</h3>
    <small>从记录日之后首个公布的净值起，取满期当日或之后首个净值。含分红再投资，不含申赎费。只显示公开基金区间回报，个人收益看实际复利。</small>
    ${notes.length?notes.slice().reverse().map((n,i)=>`<details ${i?"":"open"}><summary>${h(n.name)}<small>${n.date} · ${n.code}</small></summary>
      <p>${h(n.reason)}</p><p class="fj-risk">复查条件　${h(n.risk)}</p>
      <small>${strategies[n.choice].title} · 当时${states[n.status]} · 组合预算 ¥${n.budget} · 已核可投 ¥${money(n.placed)}<br>
      ${n.asOf?n.asOf+" 市盈率 / 市净率分位 "+pct(n.pe)+" / "+pct(n.pb):"当时缺少指数估值"} · ${h(n.batch)}</small>
      ${checkpoints(n,ctx.data).map(m=>`<div class="fj-line"><b>${m.months} 个月</b><span>${m.date}</span><span>${m.change==null?m.state:pct(m.change)}</span></div>${m.first?`<small>${m.first} 至 ${m.last}</small>`:""}`).join("")}
      <div class="fj-actions"><button data-fj-revisit="${n.code}">重新研究</button><button data-fj-delete="${notes.length-i-1}">删除记录</button></div>
    </details>`).join(""):"<p>记录后，在这里逐次对照 1、3、6、12 个月的结果。</p>"}
    </section></div>`;
}

async function publicSnapshot(){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),15000);
  try{
    const [latest,data,stock]=await Promise.all(["latest","discovery","daily_stock"].map(async key=>{
      const response=await fetch("https://135-github.github.io/global-flow-radar/data/"+key+".json",
        {signal:controller.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
      if(!response.ok)throw Error();
      return response.json();
    }));
    const ctx=researchContext(latest,data,stock);
    if(!ctx.data||stock.batch_id!==data.batch_id||stock.day!==data.day)throw Error();
    return ctx;
  }finally{clearTimeout(timer);}
}

export async function openJourney({host,trigger,book,guide,catalog,latest,commit,go}){
  const panel=document.createElement("dialog");
  panel.className="fj-desk";
  panel.setAttribute("aria-label","长期投资工作台");
  const offline=location.protocol==="file:";
  panel.innerHTML=`<div class="fj-header"><h2>长期投资工作台</h2><button data-fj-close>收起</button></div>
    <div class="fj-tabs">${tabs.map((t,i)=>nav(i,t)).join("")}</div>
    <div class="fj-header"><small data-fj-source>正在核对公开资料…</small>${offline?'<button data-fj-sync title="只获取公开资料，持仓不上传">联网更新本面板</button>':""}</div>
    <p role="status" data-fj-message></p><div data-fj-body></div>`;
  const q=s=>panel.querySelector(s),body=q("[data-fj-body]"),message=q("[data-fj-message]");
  let timer;
  panel.onclose=()=>{clearInterval(timer);panel.remove();};
  panel.onclick=e=>{if(e.target.closest("[data-fj-close]"))panel.close();};
  placeTool(panel,host,trigger);
  const preferred=g=>catalog.find(f=>f.group===g&&book.rows.some(r=>r.code===f.code&&r.group===g&&r.amount&&!r.partial))||catalog.find(f=>f.group===g);
  const {overlap}=summary(book.rows);
  const state={book,guide:{...guide},catalog,ctx:researchContext(null,null,null),tab:0,years:1,
    fund:preferred(overlap[0]?.key)||catalog.find(f=>book.rows.some(r=>r.amount&&r.code===f.code))||catalog[0],
    shocks:sleeves.map(s=>s.shock),reason:"",risk:""};
  const drafts=new Map();
  function setFund(fund){
    if(!fund||fund===state.fund)return;
    drafts.set(state.fund.code,[state.reason,state.risk]);
    state.fund=fund;
    [state.reason,state.risk]=drafts.get(fund.code)||["",""];
  }
  function draw(tab=state.tab){
    state.tab=tab;
    panel.querySelectorAll(".fj-tabs button").forEach((el,i)=>el.setAttribute("aria-pressed",String(i===tab)));
    const {data}=state.ctx;
    q("[data-fj-source]").textContent=(data?"研究数据 "+data.day:"公开资料待更新")+(offline?" · 个人记录仅在本机":" · "+state.fund.code);
    body.innerHTML=[directions,compare,allocation,journal][tab](state);
  }
  function selectTab(n){
    draw(n);
    panel.scrollIntoView({block:"start",behavior:"instant"});
    q(".fj-tabs [aria-pressed=true]").focus({preventScroll:true});
  }
  const [data,stock]=await Promise.all([loadDiscovery().catch(()=>null),loadDailyStock().catch(()=>null)]);
  if(!panel.open)return;
  state.ctx=researchContext(latest(),data,stock);
  draw();
  const refreshDay=()=>{
    if(state.ctx.day===today())return;
    state.ctx=researchContext(null,null,null);
    draw();
    message.textContent="已跨日。请重新核对额度并刷新研究资料。";
  };
  timer=setInterval(refreshDay,30000);
  panel.oninput=e=>{
    const el=e.target;
    if(el.dataset.fjNote)state[el.dataset.fjNote]=el.value;
    if(el.matches("[data-fj-budget],[data-fj-change]")){
      if(el.hasAttribute("data-fj-budget"))state.guide.budget=el.valueAsNumber;
      else state.shocks[Number(el.dataset.fjChange)]=el.valueAsNumber;
      q("[data-fj-money]").innerHTML=calculation(state);
    }
  };
  panel.onchange=e=>{
    if(!e.target.matches("[data-fj-code]"))return;
    setFund(catalog.find(f=>f.code===e.target.value));
    draw();
    q("[data-fj-code]").focus({preventScroll:true});
  };
  panel.onclick=async e=>{
    const button=e.target.closest("button");
    if(!button||!panel.open)return;
    const a=button.dataset;
    message.textContent="";
    if("fjClose" in a)return panel.close();
    if(a.fjGo){
      if(a.fjGo.startsWith("check")&&!checkPlan(state.book,state.guide)){
        message.textContent="请先填写有效的整元预算。";
        q("[data-fj-budget]")?.focus();return;
      }
      return go(a.fjGo,{...state.guide});
    }
    if("fjSync" in a){
      button.disabled=true;
      message.textContent="只读取通用公开资料，不上传清单。";
      try{
        const newer=await publicSnapshot();
        if(!panel.open)return;
        if(!checkPlan(state.book,state.guide)){message.textContent="请先填写有效的整元预算。";return;}
        if(state.ctx.data?.day>newer.data.day)throw Error();
        state.ctx=newer;
        draw();
        message.textContent="本面板已更新。重新打开文件时仍使用内置快照。";
      }catch{message.textContent="联网更新失败或批次不一致，已保留原资料。";}
      finally{button.disabled=false;}
      return;
    }
    refreshDay();
    if(a.fjTab!==undefined){
      if(!checkPlan(state.book,state.guide)&&state.tab===2){
        q("[data-fj-budget]")?.focus();
        message.textContent="请先填写有效的整元预算。";return;
      }
      selectTab(Number(a.fjTab));return;
    }
    if(a.fjLane)setFund(preferred(a.fjLane));
    if(a.fjPick||a.fjRevisit){
      const selected=catalog.find(f=>f.code===(a.fjPick||a.fjRevisit));
      if(!selected){message.textContent="此份额已不在当前样本内。";return;}
      setFund(selected);
      if(a.fjRevisit){selectTab(0);return;}
    }
    if(a.fjYears)state.years=Number(a.fjYears);
    if(a.fjChoice!==undefined){
      if(!checkPlan(state.book,state.guide)){
        message.textContent="请先填写有效的整元预算。";
        q("[data-fj-budget]").focus();return;
      }
      state.guide.choice=Number(a.fjChoice);
    }
    try{
      if("fjSave" in a){
        const {book,fund,guide,ctx,reason,risk}=state;
        state.book=commit(observe(book,fund,guide,ctx,indexPosition(ctx.data,fund.group,ctx.day),reason,risk));
        state.reason=state.risk="";
        message.textContent="已保存观察。没有买入或修改持仓。";
      }
      if(a.fjDelete!==undefined){
        if(!confirm("删除这条本机观察记录？持仓与交易不受影响。"))return;
        state.book=commit({...state.book,journal:state.book.journal.filter((_,i)=>i!==Number(a.fjDelete))});
        message.textContent="已删除这条观察记录。";
      }
    }catch(error){message.textContent=error.message;return;}
    const scroll=q(".fj-lanes")?.scrollLeft;
    draw();
    if(a.fjLane&&scroll)q(".fj-lanes").scrollLeft=scroll;
    if(a.fjLane||a.fjYears||a.fjPick||a.fjChoice!==undefined)q("[aria-pressed=true]"+(a.fjLane?"[data-fj-lane]":a.fjYears?"[data-fj-years]":a.fjPick?"[data-fj-pick]":"[data-fj-choice]"))?.focus({preventScroll:true});
  };
}
