import { escHtml as esc, fmtNum } from "../format.js";

const finite = Number.isFinite;
const fmt = (v, unit="", n=2) => finite(v) ? fmtNum(v,n)+unit : "—";
const amount = v => fmt(v/1e8, " 亿");
const reason = r => [...r.missing.map(x=>"待核实"+x),...r.reasons];
const labels = {pass:"待尽调",reject:"暂缓",missing:"资料不足"};
const open = c => `<button type="button" class="cr-open" data-company="${esc(c.code)}">${esc(c.name)} →</button>`;
const method = `<details class="cp-method"><summary>筛选条件与数据口径</summary>
<p>仅看预选的 A 股非金融企业。至少半数公司有同一期可比报表。剔除风险警示、退市标记、过期或缺失记录。要求当期归母、扣非、经营现金和净资产收益率为正，经营现金至少为合并净利润的 80%，负债率不高于 60%，扣非利润同比降幅不超过 15%。</p>
<p>五年归母和扣非逐年为正，净资产收益率中位数至少 10%，当期不低于同行中位数。至少三年经营现金覆盖合并净利润。经营现金减购建长期资产支出，至少四年且最近一年为正，五年合计覆盖分配股利、利润及付息支出。</p>
<p>过去五个完整自然年逐年有现金派息，按实际除息日统计。近十二个月税前股息率至少 3%，乘滚动市盈率估算的派息比例不高于 85%。近一年有送转或已标注特别派息时留待复核。滚动市盈率为正，不高于 20 倍及同行正市盈率中位数，同行比较至少需要五家其他公司。</p>
<p>这些阈值是研究假设，可能漏掉高投入期的好公司。每个报告期一次性列出全部达标者，每家公司最多新增一次。只在新达标者中按当期财务初筛得分选一篇详解。同日发布记录锁定，缺数据时暂停新增，旧记录保留旧口径。</p></details>`;

export function screeningHTML(doc) {
  const s=doc.screen, cards=doc.library?.cards || [];
  if (!s || s.day!==doc.day) return `<div class="cr-report cr-pane" role="status">本批长期筛选数据暂缺。可查阅已有公司档案及历次入选记录。</div>`;
  const byCode=new Map(cards.map(c=>[c.code,c]));
  const rows=cards.filter(c=>s.items[c.code]);
  const result=(code)=>s.complete ? s.items[code].state : "missing";
  const group=key=>rows.filter(c=>result(c.code)===key);
  const missing=group("missing").length;
  const name=code=>byCode.get(code)?.name || code;
  const chosen=s.complete ? s.qualified.map(k=>byCode.get(k)).filter(Boolean) : [];
  const headline=!s.complete ? "等待完整数据" : chosen.length ? chosen.length+" 家待尽调" : "本期没有公司达标";
  const desc=doc.status==="price_pending" ? "价格尚未通过独立核对，暂停发布本期详解。" :
    !s.complete ? "财报、估值或同行数据未齐，暂停新增。已有档案仍可查阅。" :
    s.new.length ? "本期新增 "+s.new.map(name).join("、") : "今日无新增";
  const changed=s.dropped.length ? `<p class="cp-alert">退出观察 · ${s.dropped.map(code=>esc(name(code))+"（"+esc(s.items[code].reasons[0])+"）").join("、")}</p>` : "";
  return `<article class="cr-report cp-scan"><header class="cr-head">
    <div><h2>${esc(headline)}</h2><small>${esc(doc.day)} · ${esc(desc)}</small></div>
    <button type="button" class="cr-open" data-study="plan">比较配比 →</button></header>
    <div class="cp-counts">${[["样本公司",doc.pool],["待尽调",s.complete?chosen.length:"—"],["暂缓研究",s.complete?group("reject").length:"—"],["资料不足",s.complete?missing:"—"]].map(([t,n])=>`<div><small>${t}</small><strong>${n??"—"}</strong></div>`).join("")}</div>
    ${changed}
    ${chosen.map(c=>{const r=s.items[c.code]; return `<section class="cr-pane cp-idea">
      <div class="ds-row"><div><h3>${esc(c.name)}</h3><small>${esc(c.code)} · ${esc(c.industry)}</small></div>
        <button type="button" class="cr-open" data-company="${esc(c.code)}" aria-label="查看${esc(c.name)}公司档案">公司档案 →</button></div>
      <dl class="cp-readings">${[["收盘价",fmt(r.price," 元")],["滚动市盈率",fmt(r.pe," 倍")],["税前股息率",fmt(r.yield_pct,"%")],["现金覆盖",fmt(r.coverage," 倍")]].map(([title,value])=>`<div><dt>${title}</dt><dd>${value}</dd></div>`).join("")}</dl>
      <p><b>入选依据</b> 连续五年盈利并派息，最近一年扣除长期资产投入后还剩 ${amount(r.free)}元。</p>
      <p class="cp-risk"><b>重点核实</b> ${esc(c.risk)}</p>
      <details class="cp-method"><summary>分红压力测试与现金覆盖</summary>
        <p>近十二个月税前股息率为 ${fmt(r.yield_pct,"%")}。${finite(r.yield_pct)?`若派息减少三成、股价不变，股息率降至 ${fmt(r.yield_pct*.7,"%")}，${r.yield_pct*.7<3?"跌破筛选线。":"仍需核实现金覆盖。"}`:"缺少派息数据，暂不推算。"}</p>
        <p>过去五年，经营现金净额扣除长期资产投入后的余额，合计为同期分配和付息支出的 ${fmt(r.coverage," 倍")}。通过筛选后仍需核对原始公告。</p>
      </details></section>`}).join("")}
    <div class="cr-pane cp-checks"><details><summary>逐家查看筛选结果 · ${rows.length} 家</summary>
    <p>财报初筛通过 ${doc.eligible??"—"} 家，再核对五年现金流、估值与分红记录。</p>
    ${["pass","reject","missing"].map(k=>group(k).map(c=>`<div class="cp-log">${open(c)}<small>${s.complete?labels[k]:"暂停"} · ${esc(c.code)}</small>
    <span>${esc(reason(s.items[c.code]).join("、") || (s.complete?"量化条件已满足，待查原始公告":"等待完整批次"))}</span></div>`).join("")).join("")}</details>${method}</div>
    </article>`;
}

export function diligenceHTML(c, screen) {
  const r=screen?.items?.[c.code];
  if (!r) return "";
  const msg=reason(r).join("、") || (screen.complete ? "通过量化条件。仍需逐项核对公司公告和行业周期。" : "当前批次缺数据，暂停判断。");
  const rows=c.annual.map(y=>`<tr><th>${y.year}</th><td>${finite(y.capex)?fmt(y.capex/1e8):"—"}</td><td>${finite(y.capex)&&finite(y.cash)?fmt((y.cash-y.capex)/1e8):"—"}</td><td>${finite(y.distributions)?fmt(y.distributions/1e8):"—"}</td></tr>`).join("");
  return `<section class="cr-pane cp-evidence"><h3>长期复核 · ${screen.complete?labels[r.state]:"暂停"}<small>财报期 ${esc(screen.period || "待核实")}</small></h3>
    <p>${esc(msg)}</p>
    <div class="cp-pair"><div><b>派息与现金</b><p>五年现金覆盖 ${fmt(r.coverage," 倍")}，近十二月派息相对盈利约 ${fmt(r.payout,"%")}。当前负债率 ${fmt(r.debt,"%")}。</p></div>
    <div><b>估值压力测试</b><p>${finite(r.boundary)?`若派息和盈利不变，同时满足 3% 股息率与 ${fmt(r.pe_limit," 倍")}市盈率上限的价格约为 ${fmt(r.boundary," 元")}。仅为条件边界，无法代表内在价值。`:"缺少可比信息，暂不算价格边界。"}</p></div></div>
    <details class="cp-method"><summary>查看五年现金去向 · 亿元</summary>
    <table><thead><tr><th>年度</th><th>长期投入</th><th>剩余现金</th><th>分配及付息</th></tr></thead><tbody>${rows}</tbody></table>
    <small>剩余现金按经营现金净额减购建长期资产支出估算，未扣并购和偿还本金。分配及付息还含利润分配与利息，并非全给普通股股东。数据来自东方财富合并现金流量表。</small></details>
    <div class="cp-review" data-review="${esc(c.code)}" data-period="${esc(screen.period||"")}">
    <h3>我的尽调记录 <small>按公司和报告期保存在本机</small></h3>
    ${["竞争优势能否维持，收入是否依赖少数客户","回款、存货和资本开支是否支持正常派息","债务到期、担保、关联交易及审计意见是否安全","若景气回落，持有理由何时失效，何时复查"].map((t,i)=>`<label>${t}<select data-answer="${i}"><option>待核实</option><option>有证据支持</option><option>存在疑点</option></select></label>`).join("")}
    <textarea maxlength="2000" rows="3" aria-label="尽调证据与退出条件" placeholder="记下年报页码、公告链接、反面证据和复查日期"></textarea>
    <small aria-live="polite"></small></div></section>`;
}

export function bindReview(root) {
  const el=root.querySelector(".cp-review");
  if (!el) return;
  const key="gfr_research_1_"+el.dataset.review+"_"+el.dataset.period;
  const inputs=[...el.querySelectorAll("select,textarea")], status=el.querySelector("[aria-live]");
  const hint=()=>inputs.some(e=>e.value==="存在疑点")?"有未解决的疑点，暂停评估。":
    inputs.some(e=>e.value==="待核实")||!inputs.at(-1).value.trim()?"请核实原始证据。":"已记录，下一份报告需重新评估。";
  try {
    const data=JSON.parse(localStorage.getItem(key)||"[]");
    inputs.forEach((e,i)=>{if(typeof data?.[i]==="string") e.value=data[i]});
    status.textContent=hint();
  } catch { status.textContent="本机记录读取失败。"; }
  el.oninput=()=>{
    try {localStorage.setItem(key,JSON.stringify(inputs.map(e=>e.value)));status.textContent="已在本机保存。"+hint();}
    catch {status.textContent="未能在本机保存，请另行记录。";}
  };
}

const sleeves=[
  ["A 股宽基","510300","分散行业。比较同指数基金的跟踪差、费率与买卖价差。"],
  ["红利低波","512890","留意行业集中、周期高点派息和指数换仓成本。"],
  ["海外宽基","513500","看美股集中度、汇率和跨境溢价。净值未齐时暂停判断折溢价。"],
  ["中期国债","511010","利率上行会压低净价。国债 ETF 会滚动换券，无法锁定到期本金。"],
  ["现金储备",null,"应急金和近期刚性支出先留在组合之外。"],
  ["个股研究仓",null,"这是上限。没有完成尽调就留在现金，避免与指数重仓股重复。"]
];
export const mixes = {
  total:["长期总回报",[35,20,20,15,5,5]],
  balanced:["平衡回撤",[25,20,15,25,10,5]],
  income:["现金分红",[15,30,5,35,10,5]]
};
const shocks=[
  ["全球股市回撤",[-30,-22,-35,3,0,-40]],
  ["美股估值回落",[-8,-5,-35,2,0,-15]],
  ["红利走弱、利率上行",[-12,-25,-10,-6,0,-30]]
];
export function project({start,monthly,years,rate,inflation,take}, weights) {
  const values=[start,monthly,years,rate,inflation,take];
  if (values.some(v=>!finite(v)) || start<0 || start>1e9 || monthly<0 || monthly>1e7 ||
      years<1 || years>50 || !Number.isInteger(years) || rate< -50 || rate>30 ||
      inflation< -5 || inflation>25 || take<0 || take>10 || weights.length!==6 ||
      weights.some(w=>!finite(w)||w<0||w>100) || Math.abs(weights.reduce((a,b)=>a+b,0)-100)>.00001) return null;
  const monthlyFactor=(1+rate/100)**(1/12);
  let net=start, paid=0, kept=start;
  for (let m=1;m<=12*years;m++) {
    net=net*monthlyFactor+monthly;
    kept=kept*monthlyFactor+monthly;
    if (m%12===0) {
      const draw=net*take/100;
      paid+=draw;
      net-=draw;
    }
  }
  const stress=shocks.map(([title,moves])=>{
    const pct=weights.reduce((sum,w,i)=>sum+w*moves[i]/100,0);
    return {title,pct,loss:start*pct/100,recover:-100*pct/(100+pct)};
  });
  return {net,paid,kept,invested:start+monthly*12*years,real:net/(1+inflation/100)**years,stress};
}

export function planHTML(latest) {
  const funds=latest?.cn_etfs || [];
  const bond=latest?.bonds?.cn_curve?.find(t=>t.tenor==="5Y");
  return `<article class="cr-report cp-plan"><header class="cr-head"><div><div class="ds-label">配置实验　/　人民币</div>
  <h2>让长期收益留下来</h2><p>先看能承受的损失，再决定给增长、分红和防守各留多少。以下均为可编辑的研究示例。</p></div></header>
  <section class="cr-pane"><div class="cp-mode" role="group" aria-label="配置示例">${Object.entries(mixes).map(([key,[name]])=>`<button type="button" data-mix="${key}" aria-pressed="${key==="total"}">${name}</button>`).join("")}</div>
  <div class="cp-strip" aria-hidden="true"></div>
  <div class="cp-weights">${sleeves.map(([label],i)=>`<label><span>${label}</span><span><input inputmode="decimal" type="number" min="0" max="100" step="any" data-weight="${i}" value="${mixes.total[1][i]}"> %</span><small></small></label>`).join("")}</div>
  <p class="cp-sum" role="status"></p>
  <p>半年检查一次。单类偏离目标 5 个百分点时，先用新增资金补低配部分。个股仓另设上限，逻辑失效立即复查，不因股价上涨自动卖出。避免使用杠杆。</p>
  <div class="cp-inputs">${[["start","初始资金（元）",100000,0,1e9],["monthly","每月末投入（元）",2000,0,1e7],["years","持有年数",20,1,50],["rate","年化总回报（%）",5,-50,30],["inflation","年通胀（%）",2,-5,25],["take","年末提取（%）",0,0,10]].map(([id,label,v,min,max])=>`<label>${label}<input type="number" inputmode="decimal" min="${min}" max="${max}" step="${id==="years"?1:"any"}" data-input="${id}" value="${v}"></label>`).join("")}</div>
  <small>年化总回报由你假设，包含分红再投、扣除费用与税。权重改变风险测算，不自动预测回报。年末按当时资产提取，提取额可能动用本金。</small></section>
  <div class="cp-out" aria-live="polite"></div>
  <section class="cr-pane"><h3>可替代的工具 <small>仅用于对照，不自动选定产品</small></h3>
  <p>场内 ETF 和场外被动指数基金都可以跟踪同一个指数。比较总费率、长期跟踪差、申赎成本与分红方式，避免把同一指数买两遍。</p>
  <div class="cp-tools">${sleeves.map(([title,id,note])=>{
    const r=funds.find(x=>x.code===id);
    const current=r && r.as_of===latest.meta?.market_dates?.CN;
    const nav=current && r.nav_as_of===r.as_of && finite(r.premium_pct);
    return `<div><strong>${title}</strong>${id ? `<span>${esc(r?.name || "待补")} · ${id}</span>
      <small>${current?`${esc(r.as_of)}　距 52 周高点 ${fmt(r.drawdown_52w_pct,"%")}　近 20 日日均成交 ${fmt(r.avg20_turnover_yi," 亿")}`:"无同期行情"}</small>
      <small>${nav?"折溢价 "+fmt(r.premium_pct,"%"):"当日折溢价待核实"}${id==="511010" && bond?" · 5 年国债收益率 "+fmt(bond.yield,"%",3)+"（"+esc(bond.as_of)+"），与基金回报口径不同":""}</small>`:""}<p>${note}</p></div>`;
  }).join("")}</div>
  <p><b>怎样检验市场判断</b>　美国 AI 投入增长不保证股东回报。对照资本开支、自由现金流和估值。判断 A 股是否便宜，要同时看盈利是否下滑及同行估值。股息率升高也可能源于价格下跌。</p>
  <div class="cp-links"><a href="#/tab/macro?section=wealth-center">AI 与财富迁移 →</a><a href="#/tab/macro?section=decision-center">组合压力测试 →</a><a href="#/tab/bonds?section=bond-spread-strip">利率曲线 →</a></div>
  </section></article>`;
}

const yuan = v=>fmt(v," 元",0);
export function bindPlan(host) {
  const weights=[...host.querySelectorAll("[data-weight]")];
  const buttons=[...host.querySelectorAll("[data-mix]")];
  const output=host.querySelector(".cp-out");
  const paint=()=>{
    const w=weights.map(e=>e.valueAsNumber);
    const args=Object.fromEntries([...host.querySelectorAll("[data-input]")].map(e=>[e.dataset.input,e.valueAsNumber]));
    const r=project(args,w);
    const sum=w.reduce((a,b)=>a+b,0);
    for(const e of buttons) e.setAttribute("aria-pressed",String(mixes[e.dataset.mix][1].every((v,i)=>w[i]===v)));
    host.querySelector(".cp-strip").innerHTML=r?w.map(x=>`<i style="width:${x}%"></i>`).join(""):"";
    weights.forEach((el,i)=>el.closest("label").querySelector("small").textContent=r?yuan(args.start*w[i]/100):"");
    host.querySelector(".cp-sum").textContent=!r ? "合计 "+fmt(sum,"%")+"。六项比例应合计 100%，请检查输入范围与持有年数。" :
      "权益占 "+fmt(w[0]+w[1]+w[2]+w[5],"%",1)+"，防守与现金占 "+fmt(w[3]+w[4],"%",1)+"。"+(w[5]>5?"个股仓高于示例的 5% 上限，留意集中风险。":"");
    output.innerHTML=r?`<dl class="cr-facts">${[["累计投入",r.invested],["期末剩余",r.net],["按今天购买力",r.real],["累计提取",r.paid]].map(([title,v])=>`<div><dt>${title}</dt><dd>${yuan(v)}</dd></div>`).join("")}</dl>
    <div class="cr-pane"><h3>下跌时能否拿得住 <small>假设冲击一次发生，按初始资金计算</small></h3>
    <p>同样的收益假设下，如果全部再投、不提取，${args.years} 年末约 ${yuan(r.kept)}。等速复利未模拟收益顺序与波动，持续支取时遇到早期亏损可能大幅降低余额。</p>
    ${r.stress.map((x,i)=>`<div class="cp-shock"><b>${x.title}</b><span>${fmt(x.pct,"%")} · ${yuan(x.loss)}</span><small>${x.pct<0?"回本需涨 "+fmt(x.recover,"%"):"未出现亏损"}　/　六类冲击依次为 ${shocks[i][1].join("%、")}%</small></div>`).join("")}
    <small>压力情景按上方六类资产顺序、按个股仓用满测算。情景仅供比较，实际损失可能更大。</small></div>`:"";
  };
  for(const e of buttons) e.onclick=()=>{weights.forEach((el,i)=>el.value=mixes[e.dataset.mix][1][i]);paint()};
  host.querySelectorAll("input").forEach(el=>el.oninput=paint);
  paint();
}
