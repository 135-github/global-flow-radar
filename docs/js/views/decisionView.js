import {loadDecision} from "../data.js";
import {escHtml} from "../format.js";
import {presets,shocksFor,scenarioResults,availableLoss,estimateDates,scenarioShock,total,evaluate,returns,samples,summarize,benchmark,mapPositions,priceAlert,savedLimits} from "../decisionModel.js";
import {shiftMonth} from "../hypothesisModel.js";

const esc=x=>escHtml(String(x??"—"));
const formats = [0,1,2,3].map(d=>new Intl.NumberFormat("zh-CN",{minimumFractionDigits:d,maximumFractionDigits:d}));
const num=(n,d=2)=>Number.isFinite(n)?formats[d].format(n):"—";
const signed=(n,unit="%")=>Number.isFinite(n)?(n>0?"+":"")+num(n)+unit:"—";
const money=x=>Number.isFinite(x)?(x<0?"−":"")+"¥"+num(Math.abs(x),0):"—";
const color=x=>x<0?"loss":x>0?"gain":"muted";
const amount=x=>`<b class="dc-${color(x)}">${signed(x)}</b>`;
const states={clear:"未触发",watch:"关注",failed:"失效",missing:"待核对",pending:"等待样本"};
const status=k=>`<span class="dc-badge" data-state="${k}">${states[k]}</span>`;
const cases={risk:"权益急跌",rates:"利率上行",inflation:"资源涨价"};
const tabs={compare:"历史相似时期",stress:"组合压力测试",alerts:"逻辑失效预警"};
const prefs={balanced:"均衡示例",growth:"成长示例",defensive:"防御示例"};
const storeKey="gfr_decision_v22";
const watchKey="gfr_decision_limits_v22";
const pills=(k,opts,v)=>`<div class="dc-pills">${Object.entries(opts).map(([id,t])=>
  `<button type="button" data-${k}="${esc(id)}" aria-pressed="${String(v)===id}">${esc(t)}</button>`).join("")}</div>`;
const actions=(list)=>list.map(([id,t])=>`<button type="button" data-act="${id}">${t}</button>`).join("");
const opts=(choices,v)=>Object.entries(choices).map(([id,t])=>`<option value="${esc(id)}" ${String(v)===id?"selected":""}>${esc(t)}</option>`).join("");
const grid=(head,rows)=>`<div class="dc-scroll" tabindex="0"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const stat=(k,value,note)=>`<div><small>${k}</small><strong>${value}</strong><small>${note}</small></div>`;
const select=(k,label,choices,v)=>`<label>${label}<select data-field="${k}">${opts(choices,v)}</select></label>`;
const input=(k,label,v,min,max,step=1)=>`<label>${label}<input type="number" inputmode="decimal" data-field="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
const names=d=>Object.fromEntries(Object.entries(d.names).map(([k,n])=>[k,n+" · "+k]));
const headline=(title,tool="")=>`<div class="dc-line"><h3>${title}</h3>${tool}</div>`;
const span={1:"1 个月",3:"3 个月",6:"6 个月"};

function historyPlot(d,rows,s) {
  const paths=rows.map(r=>Array.from({length:s.horizon+1},(_,i)=>{
    const end=shiftMonth(r.month,i);
    return evaluate(s.weights,returns(d.prices,r.month,end),s.amount,s.budget).change;
  }));
  const valid=paths.flat().filter(Number.isFinite);
  if(!valid.length)return '<p>当前组合缺少可比价格，请调整权重。</p>';
  const hi=Math.max(1,...valid),lo=Math.min(-1,...valid);
  const y=v=>20+(hi-v)/(hi-lo)*180,x=i=>63+485*i/s.horizon;
  const ticks=[hi,0,lo].map(v=>`<path d="M62 ${y(v)}H554" stroke="currentColor" opacity="${v===0?.45:.15}"/>${v===0||Math.abs(y(v)-y(0))>19?`<text x="54" y="${y(v)+4}" text-anchor="end">${num(v,1)}%</text>`:""}`).join("");
  const axis=paths[0].map((_,i)=>`<text x="${x(i)}" y="226" text-anchor="middle">${i?"+"+i+"月":"起点"}</text>`).join("");
  const lines=paths.map((points,k)=>{
    const coords=points.map((v,i)=>!Number.isFinite(v)?"":(i&&Number.isFinite(points[i-1])?"L":"M")+x(i)+" "+y(v)).join(" ");
    return `<g class="${s.selected===k?"dc-current":""}" data-path="${k}"><path d="${coords}" stroke="transparent" stroke-width="15" fill="none"/><path d="${coords}" stroke="currentColor" stroke-width="${s.selected===k?3.2:1.7}" fill="none"/>
      ${points.map((v,i)=>Number.isFinite(v)?`<circle cx="${x(i)}" cy="${y(v)}" r="${s.selected===k?3.6:2.2}" fill="currentColor"><title>${rows[k].month} 起 · 第 ${i} 月 ${signed(v)}</title></circle>`:"").join("")}</g>`;
  });
  const top=lines.splice(s.selected,1);
  return `<svg class="dc-chart" role="img" aria-label="不同相似月份起算的组合累计价格变动" viewBox="0 0 580 244">${ticks}${axis}${lines.join("")}${top.join("")}</svg>`;
}

function compare(d,s) {
  const rows=samples(d,s.horizon,s.weights,s.amount,s.budget);
  const r=rows[s.selected],summary=summarize(rows);
  if(!r)return '<div class="dc-box">完整历史月份不足，暂停相似期对照。其他工具可继续使用。</div>';
  const reference=benchmark(d,s.horizon,s.weights,s.amount,s.budget);
  const vector=d.features[d.anchor],prior=d.features[r.month];
  const f=d.signals.flow,c=d.signals.companies;
  const diff=summary.median-reference.median;
  const delta=Number.isFinite(diff)?`<b class="dc-${color(diff)}">${signed(diff," 个百分点")}</b>`:"样本不足";
  return `<div class="dc-layout"><div class="dc-stack">
    <article class="dc-box">${headline("相似环境之后，组合怎么走？",pills("horizon",span,s.horizon))}
      <p>${esc(s.label)} · 人民币计价 · 各段回放区间互不重叠</p>
      <div class="dc-stats">${stat("样本中位数",amount(summary.median),summary.n+" 组有效样本")}
        ${stat("上涨次数",summary.n?summary.positive+" / "+summary.n:"—","按期末价格比较")}
        ${stat("最弱样本",amount(summary.weakest),"区间期末涨跌")}</div>
      <div class="dc-line dc-selection"><span class="dc-key">${esc(r.month)} 至 ${esc(r.end)}　${amount(r.result.change)}</span>
        ${actions([["replay","在压力测试中回放 →"]])}</div>
      ${historyPlot(d,rows,s)}
      <div class="dc-reference"><span>全部 ${reference.n} 个滚动区间中位数 <b>${signed(reference.median)}</b></span><span>相似样本与其相差 ${delta}</span></div>
      <small>滚动区间可重叠。点选曲线或月份可切换高亮样本。</small>
      ${r.result.error?`<p class="dc-loss">${esc(r.result.error)}</p>`:""}
    </article>
    <article class="dc-box">${headline("为什么这两个月相似？")}
      ${grid(["指标",esc(d.anchor),esc(r.month),"差值"],d.metrics.map((k,i)=>{
        const unit=i===1?" pp":"%";
        return [esc(k),signed(vector[i],unit),signed(prior[i],unit),signed(vector[i]-prior[i]," pp")];
      }))}
      <details><summary>匹配方法、样本范围与局限</summary><p>用美国十年期实际利率水平，十年盈亏平衡通胀率、HYG / IEF 和 SPY 过去三个月的变化。pp 表示百分点。四项按历史标准差缩放，距离越小越相似。依次选最多五个后续区间互不重叠的月份，结束时间不晚于参照月。</p>
      <p>历史样本共 ${Object.keys(d.features).length} 个月。收益按买入后持有、月末价格及汇率折算，现金收益设为零。缺失价格不填零，不含分红、票息、税费。图中断点表示缺报。历史对照不代表未来表现。</p></details>
    </article></div>
    <div class="dc-stack"><article class="dc-box">${headline("相似月份")}<p>选择月份查看路径。距离越小越接近。</p>
      <div class="dc-list">${rows.map((row,i)=>`<button data-sample="${i}" aria-pressed="${s.selected===i}"><span><b>${row.month}</b><small>距离 ${num(row.distance,3)}</small></span>${amount(row.result.change)}</button>`).join("")}</div>
      <details><summary>当前组合权重</summary><p>${Object.entries(s.weights).filter(([,v])=>v>0).map(([k,v])=>esc(k)+" "+num(v,1)+"%").join("　")}　现金 ${num(Math.max(0,100-total(s.weights)),1)}%</p></details>
    </article><article class="dc-box">${headline("资金、盈利和估值")}
      <p>ETF 估算净流入 · ${esc(f.date)}</p><strong>${f.n?signed(f.net," 亿元"):"—"}</strong><small>${f.n}/${f.total} 只可用，${f.estimated} 只使用非当日净值或日期待核对</small>
      ${s.estimates?`<a class="dc-warning" href="#/tab/method?section=trust-center">${esc(s.estimates)} →</a>`:""}
      <p>年度利润增加 · ${esc(c.period)} 年</p><strong>${c.growth} / ${c.growth_n} 家</strong>
      <p>市盈率高于同行中位数</p><strong>${c.expensive} / ${c.pe_n} 家</strong><small>A 股研究库 · ${esc(c.day)}，仅比较正市盈率。此处数据不参与历史匹配。</small>
      <a href="#/tab/overview?section=daily-stock">查看好公司研究库 →</a></article></div></div>`;
}

function scenarioSummary(s) {
  return scenarioResults(s.weights,s.amount,s.budget).map(r=>`
    <button type="button" data-case="${r.key}" aria-pressed="${s.key===r.key}">
      <span>${cases[r.key]}</span>${amount(r.change)}
      <small>${r.error?"待核对":money(r.money)+(r.breached?" · 触发":"")}</small>
    </button>`).join("");
}

function outcome(d,s) {
  const result=evaluate(s.weights,s.shocks,s.amount,s.budget);
  if(result.error)return `<p class="dc-loss" role="alert">${esc(result.error)}</p>`;
  const max=Math.max(.01,...result.rows.map(r=>Math.abs(r.impact)));
  const risk=availableLoss(result,s.amount,s.budget);
  const worst=result.rows[0];
  return `<div class="dc-stats">${stat("组合变动",amount(result.change),money(result.money))}
    ${stat("冲击后价值",money(s.amount+result.money),"现金占比 "+num(result.cash,1)+"%")}
    ${stat("损失上限",result.breached?'<b class="dc-loss">已触发</b>':"未触发",money(s.amount*s.budget/100))}</div>
    <div class="dc-budget" data-over="${result.breached}">
      <div class="dc-line"><span>损失占上限 ${num(risk.used,1)}%</span><b>${risk.remaining<-.005?"超出":"剩余"} ${money(Math.abs(risk.remaining))}</b></div>
      <progress aria-label="已使用的损失额度" max="100" value="${Math.min(100,risk.used)}"></progress>
    </div>
    <h4>${worst?.impact<0?"主要拖累 · "+esc(d.names[worst.code]||worst.code):"各资产对组合的影响"}</h4>
    ${result.rows.map(r=>`<div class="dc-impact"><div><b>${esc(r.code)}</b><small>${money(r.money)}</small></div><span><i class="dc-${color(r.impact)}" style="width:${Math.abs(r.impact)*100/max}%"></i></span><b class="dc-${color(r.impact)}">${signed(r.impact," pp")}</b></div>`).join("")}
    <p>每项贡献 = 权重 × 该资产人民币涨跌。pp 为组合涨跌的百分点。未分配部分按现金处理。</p>`;
}

function stress(d,s) {
  const chosen=Object.keys(s.weights);
  const available=Object.fromEntries(Object.entries(names(d)).filter(([k])=>!chosen.includes(k)));
  return `<article class="dc-box">${headline("组合与损失上限",pills("portfolio",prefs,s.preset))}
    <div class="dc-controls">${input("amount","本金（元）",s.amount,1,1e12,.01)}${input("budget","可承受损失（%）",s.budget,.1,100,.1)}
    ${actions([["holdings","读取本机持仓"],["save","保存到本机"]])}</div>
    <p>当前使用<span data-label>${esc(s.label)}</span>。持仓按市值换算为人民币权重，只有点击后才读取。组合和上限保存在当前浏览器。</p>
    <div role="status" class="dc-notice">${esc(s.message)}</div></article>
    <div class="dc-layout dc-risk"><article class="dc-box">${headline("调整资产冲击")}
    <div class="dc-scenarios" role="group" aria-label="用相同的组合比较三种情景">${scenarioSummary(s)}</div>
    <p data-scenario>${esc(s.note)}</p>
    <div class="dc-weight"><small>资产</small><small>权重 %</small><small>人民币涨跌 %</small><span></span></div>
    ${chosen.map(k=>`<div class="dc-weight"><div>${esc(d.names[k])}<small>${esc(k)}</small></div>
       <input aria-label="${esc(k)} 权重" type="number" data-weight="${esc(k)}" min="0" max="100" step=".1" value="${s.weights[k]}">
       <input aria-label="${esc(k)} 涨跌" type="number" data-shock="${esc(k)}" min="-100" step=".1" value="${Number.isFinite(s.shocks[k])?Number(s.shocks[k].toFixed(5)):""}" placeholder="缺报">
       <button data-remove="${esc(k)}" aria-label="移除 ${esc(k)}">×</button></div>`).join("")}
    <div class="dc-line"><strong data-sum>合计 ${num(total(s.weights))}%</strong>
    ${Object.keys(available).length?`<select aria-label="添加资产" data-add><option value="">＋ 添加资产</option>${opts(available,"")}</select>`:""}</div>
    <details><summary>冲击与价格口径</summary><p>三个预设均为可修改的假设。新增境内品种按同类资产示意，不匹配时采用沪深 300 冲击，表内列出实际参数。历史回放按所选品种自身的价格计算，缺少价格请补充假设或移除。油价用布伦特连续行情近似，未计换月成本。</p></details></article>
    <article class="dc-box">${headline("情景损益")}<div id="dc-out" aria-live="polite">${outcome(d,s)}</div>
    ${actions([["compare","用当前权重对照历史 →"]])}
    <a href="#/tab/calc?section=sec-stress-sandbox">打开原有持仓压力测试 →</a></article></div>`;
}

function alerts(d,s) {
  const labels=Object.fromEntries(d.alerts.map(r=>[r.key,r.label]));
  const rule=s.limits[0];
  return `<div class="dc-layout"><div class="dc-stack"><article class="dc-box">
    ${headline("投资逻辑失效预警")}<p>前四项采用公开的示例阈值。后六项沿用假设追踪的过半规则。展开可检查触发条件。</p>
    ${d.alerts.map((r,i)=>`<details class="dc-alert" ${i===0?"open":""}><summary>${status(r.state)}<span><b>${esc(r.label)} · ${esc(r.thesis)}</b><small>${esc(r.actual)} · ${esc(r.as_of||"尚无观察")}</small></span></summary>
      <p>关注条件　${esc(r.watch)}</p><p>失效条件　${esc(r.fail)}</p><small>当前状态自 ${esc(r.since)} 起 · 阈值仅用于研究，缺数据时暂停判断。</small></details>`).join("")}
    <a href="#/tab/macro?section=hypothesis-center">核对原始假设和记录 →</a></article></div>
    <div class="dc-stack"><article class="dc-box">${headline("我的跌幅预警")}
    <p>按最近完整月末的人民币价格计算。达到阈值的 80% 提示关注，达到上限标为失效。</p>
    <div class="dc-limits">${select("asset","观察资产",names(d),rule?.asset||"SPY")}${select("months","回看周期",span,rule?.months||3)}${input("limit","跌幅上限（%）",rule?.limit||10,.1,100,.1)}</div>
    <div class="dc-buttons">${actions([["watch","保存预警"],["clear","移除所选"]])}</div><div role="status" class="dc-notice">${esc(s.message)}</div>
    <p>相同资产、相同周期再次保存会更新上限。点下方记录可编辑。</p>
    <div class="dc-personal">${s.limits.map((r,i)=>{
      const v=priceAlert(d,r);
      return `<button type="button" data-rule="${i}"><span class="dc-line"><b>${esc(r.asset)} · ${r.months} 个月</b>${amount(v.change)}${status(v.state)}</span>
        <small>${v.start?esc(v.start)+" 至 "+esc(d.anchor):"等待完整数据"} · 上限 ${esc(r.limit)}%</small></button>`;
    }).join("")||"<p>目前没有个人预警。</p>"}</div>
    <small>只在本机保存。打开页面或刷新快照后重新核对，不会发送外部消息。</small></article>
    <article class="dc-box">${headline("公开预警变化")}
    ${d.history.length?d.history.slice(0,12).map(e=>`<p>${esc(e.day)} · ${esc(labels[e.key])}<br>${states[e.before]} → ${states[e.after]}</p>`).join(""):"<p>当前状态已记录，后续变化会在云端采集后列出。</p>"}</article></div></div>`;
}

function read(key) {
  try{return JSON.parse(localStorage.getItem(key));}catch{return null;}
}

export function initDecisionView({getLatest,getCatalog,getRtQuotes}) {
  const host=document.getElementById("decision-center");
  const s={tab:"compare",horizon:3,selected:0,label:prefs.balanced,preset:"balanced",
    weights:{...presets.balanced},amount:100000,budget:10,limits:[],message:"",key:"risk",shocks:{}};
  let doc,seq=0,first=true;
  function setCase(key) {
    s.key=key;s.note=cases[key]+" · 假设情景，可逐项修改";
    s.shocks=shocksFor(s.weights,key);
  }
  function init() {
    const saved=read(storeKey);
    if(saved && saved.weights && Object.keys(saved.weights).every(k=>Object.hasOwn(doc.names,k)) &&
       !evaluate(saved.weights,saved.shocks||{},saved.amount,saved.budget).error) {
      Object.assign(s,{weights:saved.weights,shocks:saved.shocks,amount:saved.amount,budget:saved.budget,
        label:"保存的组合",preset:"",key:"",note:"已保存的冲击假设"});
    } else setCase("risk");
  }
  function draw(){
    const count=state=>doc.alerts.filter(r=>r.state===state).length;
    host.innerHTML=`<div class="dc-hero"><div><small>GLOBAL FLOW RADAR　 /　 22.0</small><h2>全球资产决策研究平台</h2>
      <p>宏观对照月 ${esc(doc.anchor)}　·　更新 ${esc(doc.generated_at.slice(5,16).replace("T"," "))}</p></div>
      <button data-act="alerts"><strong>${count("watch")}</strong> 关注　<strong>${count("failed")}</strong> 失效　→</button></div>
      ${pills("tab",tabs,s.tab)}${!doc.ready?'<p class="dc-loss">最新月份资料不足，保留可核对的历史月份，相关预警暂停判断。</p>':""}
      ${s.tab==="compare"?compare(doc,s):s.tab==="stress"?stress(doc,s):alerts(doc,s)}
      <p class="dc-footer">数据批次 ${esc(doc.batch_id)} · 研究结果仅供复盘。<a href="#/tab/method?section=trust-center">核对数据状态 →</a></p>`;
    host.dataset.batch=doc.batch_id;
  }
  function calculate(){
    host.querySelector('[data-label]').textContent=s.label;
    host.querySelector('[data-sum]').textContent="合计 "+num(total(s.weights))+"%";
    host.querySelector('#dc-out').innerHTML=outcome(doc,s);
    host.querySelector('.dc-scenarios').innerHTML=scenarioSummary(s);
    host.querySelector('.dc-notice').textContent="";
  }
  host.addEventListener("input",e=>{
    if(!doc||s.tab!=="stress")return;
    const el=e.target,a=el.dataset,v=el.valueAsNumber;
    if(a.weight){s.weights[a.weight]=v;s.preset="";s.label="自定义组合";
      host.querySelectorAll("[data-portfolio]").forEach(b=>b.setAttribute("aria-pressed","false"));}
    else if(a.shock){s.shocks[a.shock]=v;s.key="";s.note="自定义冲击";host.querySelector("[data-scenario]").textContent=s.note;
      host.querySelectorAll("[data-case]").forEach(b=>b.setAttribute("aria-pressed","false"));}
    else if(["amount","budget"].includes(a.field))s[a.field]=v;
    else return;
    calculate();
  });
  host.addEventListener("change",e=>{
    const k=e.target.value;
    if(!e.target.matches("[data-add]")||!doc||!Object.hasOwn(doc.names,k))return;
    s.weights[k]=0;
    if(s.key)s.shocks[k]=scenarioShock(k,s.key);
    s.message="";draw();
    host.querySelector(`[data-weight="${k}"]`)?.focus();
  });
  host.addEventListener("click",async e=>{
    const path=e.target.closest("[data-path]");
    if(path && doc && s.tab==="compare") {s.selected=Number(path.dataset.path);draw();return;}
    const b=e.target.closest("button");
    if(!b||!doc)return;
    const a=b.dataset,act=a.act;
    const was=s.tab;
    s.message="";
    const note=msg=>{const el=host.querySelector('.dc-notice');if(el)el.textContent=msg;};
    if(a.tab||act==="compare"||act==="alerts"){
      const dest=a.tab||act;
      if(dest==="compare"){
        const issues=evaluate(s.weights,Object.fromEntries(Object.keys(s.weights).map(k=>[k,0])),s.amount,s.budget).error;
        if(issues){s.tab="stress";s.message=issues;draw();return;}
      }
      s.tab=dest;
    }else if(a.horizon){s.horizon=Number(a.horizon);s.selected=0;}
    else if(a.sample!==undefined)s.selected=Number(a.sample);
    else if(act==="replay"){
      const r=samples(doc,s.horizon,s.weights,s.amount,s.budget)[s.selected];
      s.shocks=r.shocks;s.key="";s.note=r.month+" 至 "+r.end+" · 历史价格回放";s.tab="stress";
    }else if(a.portfolio){
      s.weights={...presets[a.portfolio]};s.label=prefs[a.portfolio];s.preset=a.portfolio;
      if(s.key)setCase(s.key);
    }else if(a.case)setCase(a.case);
    else if(a.remove){delete s.weights[a.remove];s.label="自定义组合";s.preset="";}
    else if(act==="holdings"){
      const id=seq;
      try{
        const {loadPositions,computePortfolioSnapshot}=await import("../portfolio.js");
        if(id!==seq||s.tab!=="stress")return;
        const result=mapPositions(computePortfolioSnapshot(loadPositions(),getCatalog(),getRtQuotes()).rows,doc.prices);
        if(result.error){note(result.error);return;}
        s.weights=result.weights;s.amount=result.amount;s.label="本机持仓";s.preset="";setCase(s.key||"risk");
        s.message="已按本机持仓市值计算。原持仓未改动。";
      }catch{note("暂时无法读取持仓，已保留当前设置。");return;}
    }else if(act==="save"){
      const r=evaluate(s.weights,s.shocks,s.amount,s.budget);
      if(r.error){note(r.error);return;}
      try{
        const {weights,shocks,amount,budget}=s;
        localStorage.setItem(storeKey,JSON.stringify({weights,shocks,amount,budget}));note("已保存组合和冲击参数。");
      }catch{note("本机无法保存，请检查浏览器空间。");}
      return;
    }else if(a.rule!==undefined){
      const r=s.limits[Number(a.rule)];
      for(const key of ["asset","months","limit"])host.querySelector(`[data-field="${key}"]`).value=r[key];
      host.querySelector("[data-field=limit]").focus();
      note("正在编辑 "+r.asset+" · "+r.months+" 个月");
      return;
    }else if(act==="watch"||act==="clear"){
      const field=k=>host.querySelector(`[data-field="${k}"]`).value;
      const rule={asset:field("asset"),months:Number(field("months")),limit:Number(field("limit"))};
      if(act==="watch" && !(rule.limit>0&&rule.limit<=100)){note("请填写有效跌幅上限。");return;}
      try{
        const existing=savedLimits(JSON.parse(localStorage.getItem(watchKey)),doc.names);
        const rest=existing.filter(x=>x.asset!==rule.asset||x.months!==rule.months);
        if(act==="clear" && rest.length===existing.length){note("当前资产和周期没有已保存的预警。");return;}
        const next=act==="watch"?[rule,...rest]:rest;
        if(next.length)localStorage.setItem(watchKey,JSON.stringify(next));else localStorage.removeItem(watchKey);
        s.limits=next;
        s.message=(act==="watch"?"已在本机保存":"已移除")+" "+rule.asset+" · "+rule.months+" 个月";
      }catch{note("无法更新本机预警。");return;}
    }else return;
    draw();
    if(was!==s.tab)host.scrollIntoView({block:"start"});
  });
  async function activate(){
    const id=++seq;delete host.dataset.batch;
    host.innerHTML='<p class="chapter-wait" role="status">正在核对决策研究数据…</p>';
    try{
      const data=await loadDecision();
      if(id!==seq)return;
      if(!data||data.batch_id!==getLatest()?.batch_id||data.generated_at!==getLatest()?.meta?.generated_at)throw Error();
      doc=data;
      s.estimates=estimateDates(getLatest());
      s.limits=savedLimits(read(watchKey),doc.names);
      if(!doc.matches[s.horizon]?.[s.selected])s.selected=0;
      if(first){init();first=false;}
      draw();
    }catch{
      if(id!==seq)return;
      doc=null;host.innerHTML='<div class="dc-box" data-retry-chapter role="status"><h3>正在等本批研究数据</h3><p>同批次决策数据暂不可用。为避免混用不同时间的行情，已暂停计算。恢复联网后会重试。</p><button class="ctrl-btn">重新加载</button>　<a href="#/tab/method?section=trust-center">检查数据来源</a></div>';
      host.querySelector("button").onclick=activate;
    }
  }
  return {activate,reset(){seq++;doc=null;delete host.dataset.batch;}};
}
