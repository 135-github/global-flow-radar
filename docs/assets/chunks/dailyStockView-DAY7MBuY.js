import"./studio-panel-styles-B9oTv2Ec.js";import{e as c,a as g,f as O}from"./opening-a4xEWcXw.js";const k=Number.isFinite,$=(e,t="",s=2)=>k(e)?g(e,s)+t:"—",ae=e=>$(e/1e8," 亿"),G=e=>[...e.missing.map(t=>"待核实"+t),...e.reasons],J={pass:"待尽调",reject:"暂缓",missing:"资料不足"},W=e=>`<button type="button" class="cr-open" data-company="${c(e.code)}">${c(e.name)} →</button>`,ne=`<details class="cp-method"><summary>筛选条件与数据口径</summary>
<p>仅看预选的 A 股非金融企业。至少半数公司有同一期可比报表。剔除风险警示、退市标记、过期或缺失记录。要求当期归母、扣非、经营现金和净资产收益率为正，经营现金至少为合并净利润的 80%，负债率不高于 60%，扣非利润同比降幅不超过 15%。</p>
<p>五年归母和扣非逐年为正，净资产收益率中位数至少 10%，当期不低于同行中位数。至少三年经营现金覆盖合并净利润。经营现金减购建长期资产支出，至少四年且最近一年为正，五年合计覆盖分配股利、利润及付息支出。</p>
<p>过去五个完整自然年逐年有现金派息，按实际除息日统计。近十二个月税前股息率至少 3%，乘滚动市盈率估算的派息比例不高于 85%。近一年有送转或已标注特别派息时留待复核。滚动市盈率为正，不高于 20 倍及同行正市盈率中位数，同行比较至少需要五家其他公司。</p>
<p>这些阈值是研究假设，可能漏掉高投入期的好公司。每个报告期一次性列出全部达标者，每家公司最多新增一次。只在新达标者中按当期财务初筛得分选一篇详解。同日发布记录锁定，缺数据时暂停新增，旧记录保留旧口径。</p></details>`;function oe(e){const t=e.screen,s=e.library?.cards||[];if(!t||t.day!==e.day)return'<div class="cr-report cr-pane" role="status">本批长期筛选数据暂缺。可查阅已有公司档案及历次入选记录。</div>';const a=new Map(s.map(l=>[l.code,l])),n=s.filter(l=>t.items[l.code]),o=l=>t.complete?t.items[l].state:"missing",i=l=>n.filter(u=>o(u.code)===l),d=i("missing").length,p=l=>a.get(l)?.name||l,r=t.qualified.map(l=>a.get(l)).filter(Boolean),m=t.complete?r.length?r.map(l=>l.name).join("、"):"本期没有公司达标":"等待完整数据",b=e.status==="price_pending"?"价格尚未通过独立核对，暂停发布本期详解。":t.complete?t.new.length?"新达标 "+t.new.map(p).join("、")+"。先核实现金来源和估值，再考虑承担个股风险。":"今天没有新增。继续跟踪已有研究，条件未满足时可以保留现金。":"财报、估值或同行数据未齐，暂停新增。已有档案仍可查阅。",_=t.dropped.length?`<p class="cp-alert">退出观察 · ${t.dropped.map(l=>c(p(l))+"（"+c(t.items[l].reasons[0])+"）").join("、")}</p>`:"",f=t.complete?r.length:"—";return`<article class="cr-report cp-scan"><header class="cr-head"><div>
    <div class="ds-label">长期复利研究　/　${c(e.day)}　·　${t.complete?"通过后仍需核实":"暂停筛选"}</div>
    <h2>${c(m)}</h2><p>${c(b)}</p></div>
    <button type="button" class="cp-cta" data-study="plan">比较资产配比 →</button></header>
    <div class="cp-counts">${[["样本公司",e.pool],["财报初筛",e.eligible],["进入尽调",f],["资料不足",t.complete?d:"—"]].map(([l,u])=>`<div><small>${l}</small><strong>${u}</strong></div>`).join("")}</div>
    ${_}
    ${r.map(l=>{const u=t.items[l.code];return`<section class="cr-pane cp-idea">
      <div class="ds-row"><strong>${c(l.code)} · ${c(l.industry)}</strong>${W(l)}</div>
      <p>五年逐年盈利和派息。扣除长期资产投入后，最新年报还剩 ${ae(u.free)}元，五年现金对分配和付息支出的覆盖为 ${$(u.coverage," 倍")}。</p>
      <div class="cp-pair"><div><b>价格与分红</b><p>收盘 ${$(u.price," 元")}，滚动市盈率 ${$(u.pe," 倍")}，近十二个月税前股息率 ${$(u.yield_pct,"%")}。</p></div>
      <div><b>如果派息减少三成</b><p>按同一价格，股息率降至 ${$(u.yield_pct*.7,"%")}。${u.yield_pct*.7<3?"跌破筛选线。":"仍需核实现金覆盖。"}</p></div></div>
      <p><b>重点核实　</b>${c(l.risk)}</p></section>`}).join("")}
    <div class="cr-pane cp-checks"><details><summary>逐家查看筛选结果 · ${n.length} 家</summary>
    ${["pass","reject","missing"].map(l=>i(l).map(u=>`<div class="cp-log">${W(u)}<small>${t.complete?J[l]:"暂停"} · ${c(u.code)}</small>
    <span>${c(G(t.items[u.code]).join("、")||(t.complete?"量化条件已满足，待查原始公告":"等待完整批次"))}</span></div>`).join("")).join("")}</details>${ne}</div>
    </article>`}function ie(e,t){const s=t?.items?.[e.code];if(!s)return"";const a=G(s).join("、")||(t.complete?"通过量化条件。仍需逐项核对公司公告和行业周期。":"当前批次缺数据，暂停判断。"),n=e.annual.map(o=>`<tr><th>${o.year}</th><td>${k(o.capex)?$(o.capex/1e8):"—"}</td><td>${k(o.capex)&&k(o.cash)?$((o.cash-o.capex)/1e8):"—"}</td><td>${k(o.distributions)?$(o.distributions/1e8):"—"}</td></tr>`).join("");return`<section class="cr-pane cp-evidence"><h3>长期复核 · ${t.complete?J[s.state]:"暂停"}<small>财报期 ${c(t.period||"待核实")}</small></h3>
    <p>${c(a)}</p>
    <div class="cp-pair"><div><b>派息与现金</b><p>五年现金覆盖 ${$(s.coverage," 倍")}，近十二月派息相对盈利约 ${$(s.payout,"%")}。当前负债率 ${$(s.debt,"%")}。</p></div>
    <div><b>估值压力测试</b><p>${k(s.boundary)?`若派息和盈利不变，同时满足 3% 股息率与 ${$(s.pe_limit," 倍")}市盈率上限的价格约为 ${$(s.boundary," 元")}。仅为条件边界，无法代表内在价值。`:"缺少可比信息，暂不算价格边界。"}</p></div></div>
    <details class="cp-method"><summary>查看五年现金去向 · 亿元</summary>
    <table><thead><tr><th>年度</th><th>长期投入</th><th>剩余现金</th><th>分配及付息</th></tr></thead><tbody>${n}</tbody></table>
    <small>剩余现金按经营现金净额减购建长期资产支出估算，未扣并购和偿还本金。分配及付息还含利润分配与利息，并非全给普通股股东。数据来自东方财富合并现金流量表。</small></details>
    <div class="cp-review" data-review="${c(e.code)}" data-period="${c(t.period||"")}">
    <h3>我的尽调记录 <small>按公司和报告期保存在本机</small></h3>
    ${["竞争优势能否维持，收入是否依赖少数客户","回款、存货和资本开支是否支持正常派息","债务到期、担保、关联交易及审计意见是否安全","若景气回落，持有理由何时失效，何时复查"].map((o,i)=>`<label>${o}<select data-answer="${i}"><option>待核实</option><option>有证据支持</option><option>存在疑点</option></select></label>`).join("")}
    <textarea maxlength="2000" rows="3" aria-label="尽调证据与退出条件" placeholder="记下年报页码、公告链接、反面证据和复查日期"></textarea>
    <small aria-live="polite"></small></div></section>`}function re(e){const t=e.querySelector(".cp-review");if(!t)return;const s="gfr_research_1_"+t.dataset.review+"_"+t.dataset.period,a=[...t.querySelectorAll("select,textarea")],n=t.querySelector("[aria-live]"),o=()=>a.some(i=>i.value==="存在疑点")?"有未解决的疑点，暂停评估。":a.some(i=>i.value==="待核实")||!a.at(-1).value.trim()?"请核实原始证据。":"已记录，下一份报告需重新评估。";try{const i=JSON.parse(localStorage.getItem(s)||"[]");a.forEach((d,p)=>{typeof i?.[p]=="string"&&(d.value=i[p])}),n.textContent=o()}catch{n.textContent="本机记录读取失败。"}t.oninput=()=>{try{localStorage.setItem(s,JSON.stringify(a.map(i=>i.value))),n.textContent="已在本机保存。"+o()}catch{n.textContent="未能在本机保存，请另行记录。"}}}const K=[["A 股宽基","510300","分散行业。比较同指数基金的跟踪差、费率与买卖价差。"],["红利低波","512890","留意行业集中、周期高点派息和指数换仓成本。"],["海外宽基","513500","看美股集中度、汇率和跨境溢价。净值未齐时暂停判断折溢价。"],["中期国债","511010","利率上行会压低净价。国债 ETF 会滚动换券，无法锁定到期本金。"],["现金储备",null,"应急金和近期刚性支出先留在组合之外。"],["个股研究仓",null,"这是上限。没有完成尽调就留在现金，避免与指数重仓股重复。"]],H={total:["长期总回报",[35,20,20,15,5,5]],balanced:["平衡回撤",[25,20,15,25,10,5]],income:["现金分红",[15,30,5,35,10,5]]},Z=[["全球股市回撤",[-30,-22,-35,3,0,-40]],["美股估值回落",[-8,-5,-35,2,0,-15]],["红利走弱、利率上行",[-12,-25,-10,-6,0,-30]]];function le({start:e,monthly:t,years:s,rate:a,inflation:n,take:o},i){if([e,t,s,a,n,o].some(f=>!k(f))||e<0||e>1e9||t<0||t>1e7||s<1||s>50||!Number.isInteger(s)||a<-50||a>30||n<-5||n>25||o<0||o>10||i.length!==6||i.some(f=>!k(f)||f<0||f>100)||Math.abs(i.reduce((f,l)=>f+l,0)-100)>1e-5)return null;const p=(1+a/100)**(1/12);let r=e,m=0,b=e;for(let f=1;f<=12*s;f++)if(r=r*p+t,b=b*p+t,f%12===0){const l=r*o/100;m+=l,r-=l}const _=Z.map(([f,l])=>{const u=i.reduce((v,S,q)=>v+S*l[q]/100,0);return{title:f,pct:u,loss:e*u/100,recover:-100*u/(100+u)}});return{net:r,paid:m,kept:b,invested:e+t*12*s,real:r/(1+n/100)**s,stress:_}}function ce(e){const t=e?.cn_etfs||[],s=e?.bonds?.cn_curve?.find(a=>a.tenor==="5Y");return`<article class="cr-report cp-plan"><header class="cr-head"><div><div class="ds-label">配置实验　/　人民币</div>
  <h2>让长期收益留下来</h2><p>先看能承受的损失，再决定给增长、分红和防守各留多少。以下均为可编辑的研究示例。</p></div></header>
  <section class="cr-pane"><div class="cp-mode" role="group" aria-label="配置示例">${Object.entries(H).map(([a,[n]])=>`<button type="button" data-mix="${a}" aria-pressed="${a==="total"}">${n}</button>`).join("")}</div>
  <div class="cp-strip" aria-hidden="true"></div>
  <div class="cp-weights">${K.map(([a],n)=>`<label><span>${a}</span><span><input inputmode="decimal" type="number" min="0" max="100" step="any" data-weight="${n}" value="${H.total[1][n]}"> %</span><small></small></label>`).join("")}</div>
  <p class="cp-sum" role="status"></p>
  <p>半年检查一次。单类偏离目标 5 个百分点时，先用新增资金补低配部分。个股仓另设上限，逻辑失效立即复查，不因股价上涨自动卖出。避免使用杠杆。</p>
  <div class="cp-inputs">${[["start","初始资金（元）",1e5,0,1e9],["monthly","每月末投入（元）",2e3,0,1e7],["years","持有年数",20,1,50],["rate","年化总回报（%）",5,-50,30],["inflation","年通胀（%）",2,-5,25],["take","年末提取（%）",0,0,10]].map(([a,n,o,i,d])=>`<label>${n}<input type="number" inputmode="decimal" min="${i}" max="${d}" step="${a==="years"?1:"any"}" data-input="${a}" value="${o}"></label>`).join("")}</div>
  <small>年化总回报由你假设，包含分红再投、扣除费用与税。权重改变风险测算，不自动预测回报。年末按当时资产提取，提取额可能动用本金。</small></section>
  <div class="cp-out" aria-live="polite"></div>
  <section class="cr-pane"><h3>可替代的工具 <small>仅用于对照，不自动选定产品</small></h3>
  <p>场内 ETF 和场外被动指数基金都可以跟踪同一个指数。比较总费率、长期跟踪差、申赎成本与分红方式，避免把同一指数买两遍。</p>
  <div class="cp-tools">${K.map(([a,n,o])=>{const i=t.find(r=>r.code===n),d=i&&i.as_of===e.meta?.market_dates?.CN,p=d&&i.nav_as_of===i.as_of&&k(i.premium_pct);return`<div><strong>${a}</strong>${n?`<span>${c(i?.name||"待补")} · ${n}</span>
      <small>${d?`${c(i.as_of)}　距 52 周高点 ${$(i.drawdown_52w_pct,"%")}　近 20 日日均成交 ${$(i.avg20_turnover_yi," 亿")}`:"无同期行情"}</small>
      <small>${p?"折溢价 "+$(i.premium_pct,"%"):"当日折溢价待核实"}${n==="511010"&&s?" · 5 年国债收益率 "+$(s.yield,"%",3)+"（"+c(s.as_of)+"），与基金回报口径不同":""}</small>`:""}<p>${o}</p></div>`}).join("")}</div>
  <p><b>怎样检验市场判断</b>　美国 AI 投入增长不保证股东回报。对照资本开支、自由现金流和估值。判断 A 股是否便宜，要同时看盈利是否下滑及同行估值。股息率升高也可能源于价格下跌。</p>
  <div class="cp-links"><a href="#/tab/macro?section=wealth-center">AI 与财富迁移 →</a><a href="#/tab/macro?section=decision-center">组合压力测试 →</a><a href="#/tab/bonds?section=bond-spread-strip">利率曲线 →</a></div>
  </section></article>`}const L=e=>$(e," 元",0);function de(e){const t=[...e.querySelectorAll("[data-weight]")],s=[...e.querySelectorAll("[data-mix]")],a=e.querySelector(".cp-out"),n=()=>{const o=t.map(r=>r.valueAsNumber),i=Object.fromEntries([...e.querySelectorAll("[data-input]")].map(r=>[r.dataset.input,r.valueAsNumber])),d=le(i,o),p=o.reduce((r,m)=>r+m,0);for(const r of s)r.setAttribute("aria-pressed",String(H[r.dataset.mix][1].every((m,b)=>o[b]===m)));e.querySelector(".cp-strip").innerHTML=d?o.map(r=>`<i style="width:${r}%"></i>`).join(""):"",t.forEach((r,m)=>r.closest("label").querySelector("small").textContent=d?L(i.start*o[m]/100):""),e.querySelector(".cp-sum").textContent=d?"权益占 "+$(o[0]+o[1]+o[2]+o[5],"%",1)+"，防守与现金占 "+$(o[3]+o[4],"%",1)+"。"+(o[5]>5?"个股仓高于示例的 5% 上限，留意集中风险。":""):"合计 "+$(p,"%")+"。六项比例应合计 100%，请检查输入范围与持有年数。",a.innerHTML=d?`<dl class="cr-facts">${[["累计投入",d.invested],["期末剩余",d.net],["按今天购买力",d.real],["累计提取",d.paid]].map(([r,m])=>`<div><dt>${r}</dt><dd>${L(m)}</dd></div>`).join("")}</dl>
    <div class="cr-pane"><h3>下跌时能否拿得住 <small>假设冲击一次发生，按初始资金计算</small></h3>
    <p>同样的收益假设下，如果全部再投、不提取，${i.years} 年末约 ${L(d.kept)}。等速复利未模拟收益顺序与波动，持续支取时遇到早期亏损可能大幅降低余额。</p>
    ${d.stress.map((r,m)=>`<div class="cp-shock"><b>${r.title}</b><span>${$(r.pct,"%")} · ${L(r.loss)}</span><small>${r.pct<0?"回本需涨 "+$(r.recover,"%"):"未出现亏损"}　/　六类冲击依次为 ${Z[m][1].join("%、")}%</small></div>`).join("")}
    <small>压力情景按上方六类资产顺序、按个股仓用满测算。情景仅供比较，实际损失可能更大。</small></div>`:""};for(const o of s)o.onclick=()=>{t.forEach((i,d)=>i.value=H[o.dataset.mix][1][d]),n()};e.querySelectorAll("input").forEach(o=>o.oninput=n),n()}const h=Number.isFinite,w=(e,t=2,s="")=>h(e)?g(e,t,s):"—",x=e=>w(e,2,"%"),P=e=>h(e)?w(e/1e8):"—",z=e=>h(e)?O(e,2,"%"):"—",A=(e,t)=>`<a href="${c(e)}" target="_blank" rel="noopener noreferrer">${c(t)} ↗</a>`,Q=e=>`<thead><tr>${e.map(t=>`<th scope="col">${t}</th>`).join("")}</tr></thead>`,N=(e,t,s)=>`<div><dt>${c(e)}</dt><dd>${c(t)}</dd><dd>${c(s)}</dd></div>`,V=e=>e?e.slice(0,4)+" 年"+({"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"}[e.slice(5)]||""):"报告期暂缺";function pe(e){const t=e.length===5&&e.every((n,o)=>n.year===e[0].year+o&&h(n.profit)&&h(n.core)),s=e[0]?.core,a=e.at(-1)?.core;return{full:t,profitable:t?e.filter(n=>n.profit>0&&n.core>0).length:null,cashYears:t&&e.every(n=>h(n.ratio)&&h(n.cash))?e.filter(n=>n.cash>0&&n.ratio>=1).length:null,growth:t&&e.every(n=>n.core>0)?((a/s)**.25-1)*100:null}}function ue(e,t){const a=e.annual.map(i=>`<tr><th scope="row">${c(i.year)}</th><td>${P(i.profit)}</td><td>${P(i.core)}</td><td>${x(i.roe)}</td><td>${P(i.cash)}</td><td>${w(i.ratio)}</td></tr>`).join(""),n=h(t.growth)?"扣非净利润年均复合增长 "+z(t.growth)+"。":"",o=h(t.cashYears)?"经营现金流覆盖合并净利润的有 "+t.cashYears+" 年。":"现金流覆盖年数暂缺。";return`<section class="cr-pane cr-earn"><h3>五年盈利质量 <small>金额单位为亿元 <span class="cr-leg">· 可左右滑动</span></small></h3>
    <p>${t.full?n+o:"五份年报尚未齐全，暂不判断连续盈利或计算复合增速。"}</p>
    <div class="cr-scroll" tabindex="0"><table aria-label="连续五年盈利与现金流">${Q(["年报","归母净利","扣非净利","加权 ROE","经营净现金流","现金净利比"])}<tbody>${a}</tbody></table></div>
    <small>盈利年数要求归母和扣非净利润都为正。现金净利比为经营净现金流除以合并净利润，达到 1 倍且现金流为正计为覆盖。</small></section>`}function F(e,t,s=!1){return h(e)?s&&e<=0?"不适用":!t||t.n<5||![t.low,t.high,t.median].every(h)?"样本不足":e<t.low?"低于区间":e>t.high?"高于区间":"区间内":"数据暂缺"}function Y(e,t,s,a=!1){const n=a?w:x,o=F(t,s,a),i=s?.n>=5&&h(s.low)&&h(s.high);let d="";if(i&&h(t)&&(!a||t>0)&&s.high>s.low){const p=(s.high-s.low)*.35,r=Math.min(s.low-p,t),m=Math.max(s.high+p,t),b=_=>100*(_-r)/(m-r);d=`<div class="cr-band" aria-hidden="true"><i style="left:${b(s.low)}%;width:${b(s.high)-b(s.low)}%"></i><b style="left:${b(t)}%"></b></div>`}return`<div class="cr-peer">
    <div><b>${e}</b><strong>${a&&t<=0?"—":n(t)}</strong><span>${o}</span></div>
    <div><span>同行 ${w(s?.n,0)} 家</span>${i?`<span>中位 ${n(s.median)}</span><span>${n(s.low)} – ${n(s.high)}</span>`:"<span>不足 5 家，暂不比较</span>"}</div>
    ${d}</div>`}function me(e){const t=F(e.pe,e.multiples.pe,!0),s=F(e.pb,e.multiples.pb,!0);let a="结合盈利的稳定程度和资产回报率，再判断价格是否合适。";return t==="不适用"?a="滚动盈利不为正，市盈率失去参考意义。先看利润何时恢复和现金够不够用。":[t,s].includes("样本不足")||[t,s].includes("数据暂缺")?a="比较依据不足，暂不下估值结论。":t==="低于区间"&&s==="高于区间"?a="按盈利看，定价低于多数同行。按净资产看却有溢价，要看高回报能否维持。":t==="低于区间"?a="盈利倍数偏低。若利润处在周期高位，市盈率也会暂时显得便宜。":t==="高于区间"?a="盈利倍数高于多数同行，未来利润增长放缓时，估值回落的压力更大。":t==="区间内"&&(a="盈利倍数落在同行中间区间，仍需结合增长和现金回款判断。"),`<section class="cr-pane"><h3>估值合理性 <small>收盘价 ${w(e.close)} 元</small></h3>
    <p>${a}</p>${Y("滚动市盈率",e.pe,e.multiples.pe,!0)}${Y("市净率",e.pb,e.multiples.pb,!0)}
    <small>每项只比较正倍数。相对估值不等于合理买入价。</small></section>`}function $e(e,t){const s=e.quality;return`<section class="cr-pane"><h3>行业竞争力 <small>${c(V(t))}</small></h3>
    ${[["roe","加权 ROE"],["margin","销售毛利率"],["growth","营收同比"]].map(([a,n])=>Y(n,s[a]?.value,s[a])).join("")}
    <small>同一行业、同一报告期的财务表现，不代表市场份额或长期竞争优势。</small></section>`}function he(e,t){const s=e.dividends;if(!s)return'<section class="cr-pane"><h3>分红能力</h3><p>分红明细暂缺，无法计算股息率。</p></section>';const a=Number(t.slice(0,4)),n=s.events.filter(r=>r.cash>0),o=new Set(n.filter(r=>Number(r.day.slice(0,4))<a&&Number(r.day.slice(0,4))>=a-5).map(r=>r.day.slice(0,4))).size,i=s.comparable?h(s.ttm)?`近 12 个月每股税前现金分红 ${w(s.ttm,5)} 元。`:"近 12 个月未查到已实施现金分红。":"过去一年发生送转，暂不合并每股派息。",d=h(s.yield_pct)&&e.pe>0?s.yield_pct*e.pe:null,p=n.filter(r=>/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.PDF$/i.test(r.url));return`<section class="cr-pane"><h3>分红能力 <small>按除息日统计</small></h3>
    <p>${i}过去五个完整自然年有 ${o} 年查到现金分红。</p>
    ${h(d)?`<div class="cr-payout"><strong>${x(d)}</strong> 近一年派息相对滚动盈利</div>
    <small>用股息率乘滚动市盈率估算。除息日和利润所属期不同，${d>100?"派息可能还动用了留存收益。":"与年报披露的分红率有差异。"}</small>`:""}
    ${n.length?`<details><summary>查看 ${n.length} 笔税前派息</summary><ol>${n.map(r=>`<li><span>${c(r.day)}${r.split?" · 有送转":""}</span><b>${w(r.cash,5)} 元 / 股</b></li>`).join("")}</ol>
    ${p.map(r=>A(r.url,r.day.slice(0,4)+" 特别分红公告")).join("　")}</details>`:""}
    <small>股息率为近 12 个月每股派息除以收盘价。只计已实施记录，历史金额按当时股份口径。</small></section>`}function fe(e,t,s){const a=pe(e.annual),n=encodeURIComponent(e.code),o=(e.code.startsWith("6")?"SH":"SZ")+n,i=a.profitable===5?"连续五年盈利":"归母与扣非同为正";return`<article class="cr-report"><header class="cr-head"><div><div class="ds-label">${c(e.board||e.industry)}　/　${c(e.code)}</div>
    <h2>${c(e.name)}</h2></div><span>${c(t.day)} 收盘</span></header>
    <dl class="cr-facts">${N("滚动市盈率",e.pe>0?w(e.pe,2," 倍"):"—",F(e.pe,e.multiples.pe,!0))}
    ${N("近五年盈利",a.full?a.profitable+" / 5 年":"资料不全",i)}
    ${N("近 12 月股息率",x(e.dividends?.yield_pct),"税前现金分红")}
    ${N("销售毛利率",x(e.quality.margin?.value),V(t.period))}</dl>
    ${ie(e,s)}
    <p class="cr-context">与「${c(e.board||e.industry)}」其他 A 股公司比较。蓝点代表本公司，绿色线段是同行中间 50% 的范围。各项剔除缺失值。</p>
    <div class="cr-pair">${me(e)}${$e(e,t.period)}</div>
    ${ue(e,a)}${he(e,t.day)}
    <aside><b>下一份财报看什么</b>${c(e.risk)}</aside>
    <footer>${A("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+n+"&orgId="+encodeURIComponent(e.org),"公司公告")}
    ${A("https://data.eastmoney.com/gzfx/detail/"+n+".html","估值")}
    ${A("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+o,"财务数据")}
    ${A("https://data.eastmoney.com/yjfp/detail/"+n+".html","分红")}<span>数据来自东方财富和公司公告，仅供研究。</span></footer>
  </article>`}const X=[1,5,20,60];function be(e,t){const s=(o,i)=>{if(!o)return`<td data-horizon="${i} 日后">未到期</td>`;const d=h(o.stock)&&h(o.benchmark)?o.stock-o.benchmark:null;return`<td data-horizon="${i} 日后"><b>${h(o.stock)?z(o.stock):"待补行情"}</b>
      <small>基准 ${z(o.benchmark)}</small><small>${h(d)?"差值 "+O(d,2," 个百分点"):"对比暂缺"}</small><small>${c(o.day)}</small></td>`},a=e.filter(o=>o.rule==="income-quality-v1"&&h(o.windows?.[20]?.stock)&&h(o.windows?.[20]?.benchmark)),n=a.filter(o=>o.windows[20].stock>o.windows[20].benchmark).length;return`<section class="cr-report cr-log"><div class="cr-pane">
    <h3>入选后的表现 <small>截至 ${c(t)}</small></h3>
    <p>共收录 ${e.length} 期。长期严选单独统计，${a.length?`已有 ${a.length} 期可比较 20 日表现，其中 ${n} 期跑赢沪深 300 ETF。`:"目前还没有满 20 个交易日且行情完整的记录。"}</p>
    <small>依次展示个股涨跌幅、沪深 300 ETF（510300）涨跌幅和两者的差值。点击公司名查看最新研究档案。</small>
    <div class="cr-scroll" tabindex="0"><table aria-label="历史入选公司与基准比较">${Q(["入选日 / 公司",...X.map(o=>o+" 日后")])}
      <tbody>${e.map(o=>`<tr><th scope="row"><small>${c(o.day)} · ${o.rule==="income-quality-v1"?"长期严选":"早期规则"}</small><button type="button" data-company="${c(o.code)}">${c(o.name)}</button><small>${c(o.code)} · ${w(o.close)} 元</small></th>
        ${X.map(i=>s(o.windows?.[i],i)).join("")}</tr>`).join("")}</tbody></table></div>
    <p>从入选日收盘算起，按 A 股交易日取对应日期的前复权收盘价，两端使用同一份行情。差值等于个股涨跌幅减去基准涨跌幅。停牌或缺行情不顺延。</p>
    <small>保留最近 250 期真实入选记录。收盘后才发布，入选日收盘价仅作观察起点。未计算交易费用，结果不代表可实现的收益。行情来自腾讯证券。</small>
    </div></section>`}function ye(e,t){const s=t.toLowerCase().trim();return e.filter(a=>[a.name,a.industry,a.board,a.code].some(n=>n?.toLowerCase().includes(s)))}function ve(e,t,s){const a=t.library,n=a?.day===t.day&&Array.isArray(a.cards)?a.cards:[],o=e.querySelector(".cr-daily"),i=e.querySelector(".cr-content");if(!o||!i)return;const d=new URLSearchParams(location.hash.split("?")[1]),p=n.find(l=>l.code===t.issues[0]?.code)||n[0];let r=n.find(l=>l.code===d.get("company"))||p;const m=l=>{d.delete("company"),d.delete("study"),l==="cards"&&r&&d.set("company",r.code),l!=="screen"&&l!=="cards"&&d.set("study",l);try{history.replaceState(null,"",location.hash.split("?")[0]+"?"+d)}catch{}};function b(){if(!r){i.innerHTML='<p role="status">本期公司档案正在补充，仍可查看每日一股和历史表现。</p>';return}i.innerHTML=`${a.errors?.length?'<p role="status">部分来源暂缺，空白指标不参与对比。</p>':""}
      <div class="cr-grid"><div class="cr-directory">
      <label for="cr-search">研究范围 · ${n.length} 家</label>
      <input id="cr-search" type="search" placeholder="搜索公司、代码或行业" autocomplete="off">
      <select aria-label="选择研究公司"></select>
      <div class="cr-list"></div>
      </div><div class="cr-detail"></div></div>`;const l=i.querySelector("input"),u=i.querySelector("select"),v=i.querySelector(".cr-list"),S=i.querySelector(".cr-detail"),q=(U,T=!1)=>{const j=ye(n,l.value);if(r=j.find(y=>y.code===U)||j[0]||r,v.innerHTML=j.map(y=>`<button type="button" data-id="${c(y.code)}" aria-pressed="${r===y}"><b>${c(y.name)}</b><small>${c(y.industry)}　${c(y.code)}</small></button>`).join(""),u.innerHTML=j.map(y=>`<option value="${c(y.code)}"${r===y?" selected":""}>${c(y.name)} · ${c(y.code)} · ${c(y.industry)}</option>`).join(""),u.hidden=!j.length,S.innerHTML=j.length?fe(r,a,t.screen):'<p role="status">没有匹配的公司，试试其他名称或行业。</p>',re(S),j.length&&m("cards"),T&&j.length){const y=v.querySelector("[aria-pressed=true]");y&&(v.scrollTop=y.offsetTop-v.offsetTop)}};l.oninput=()=>q(r.code,!0),u.onchange=()=>q(u.value,!0),v.onclick=U=>{const T=U.target.closest("[data-id]")?.dataset.id;T&&q(T)},q(r.code,!0)}function _(l,u){u&&(r=n.find(v=>v.code===u)),o.hidden=l!=="daily",i.hidden=l==="daily";for(const v of e.querySelectorAll("[data-study]"))v.setAttribute("aria-pressed",String(v.dataset.study===l));l==="screen"?i.innerHTML=oe(t):l==="plan"?(i.innerHTML=ce(s),de(i)):l==="cards"?b():l==="track"?i.innerHTML=be(t.tracking||[],t.day):i.replaceChildren(),m(l)}e.onclick=l=>{const u=l.target.closest("button");if(u?.dataset.study&&_(u.dataset.study),u?.dataset.company){const v=u.dataset.company;n.some(S=>S.code===v)&&(_("cards",v),window.scrollTo({top:0,behavior:"instant"}))}};const f=d.get("study");_(d.has("company")?"cards":["track","plan","daily","cards"].includes(f)?f:"screen")}const ee=[["roe","加权净资产收益率","%"],["growth","扣非净利润同比","%"],["cash_ratio","经营现金流 / 净利润"," 倍"],["debt","资产负债率","%"]],ge={"03-31":"一季度","06-30":"上半年","09-30":"前三季度","12-31":"全年"},E=e=>g(e,2,"%"),C=e=>g(e/1e8)+" 亿元",I=e=>e===0?"持平":(e>0?"增长 ":"下降 ")+E(Math.abs(e)),M=e=>/^\d{4}-\d\d-\d\d$/.test(e),R=(e,t)=>`<a href="${c(e)}" target="_blank" rel="noopener noreferrer">${t} ↗</a>`;function B(e){return e&&typeof e.code=="string"&&/^\d{6}$/.test(e.code)&&M(e.day)&&M(e.period)&&M(e.notice)&&e.period<=e.notice&&e.notice<=e.day&&e.name&&e.industry&&["profit","core","revenue","sales_growth","cash","eligible","coverage","pool"].every(t=>Number.isFinite(e[t]))&&ee.every(([t])=>Number.isFinite(e[t])&&Number.isFinite(e.medians?.[t]))&&Array.isArray(e.prices)&&e.prices.length>=21&&e.prices.at(-1)?.[0]===e.day&&e.prices.every(([t,s],a,n)=>M(t)&&(!a||t>n[a-1][0])&&Number.isFinite(s)&&s>0)}function D(e,t){const s=e.slice(-t-1),a=s.map(r=>r[1]),n=Math.min(...a),o=Math.max(...a),i=(a.at(-1)/a[0]-1)*100,d=a.map((r,m)=>[4+412*m/(s.length-1),o===n?47:86-78*(r-n)/(o-n)]),p=d.map(([r,m])=>r.toFixed(1)+","+m.toFixed(1)).join(" ");return`<div class="ds-row"><span>收盘 <b>${g(a.at(-1))}</b> 元</span>
    <strong>近 ${s.length-1} 日 ${O(i,2,"%")}</strong></div>
    <svg viewBox="0 0 420 94" preserveAspectRatio="none" role="img" aria-label="区间最低收盘 ${g(n)} 元，最高 ${g(o)} 元">
      <defs><linearGradient id="ds-fill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
      <path d="M4 47H416" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>
      <polygon points="4,94 ${p} 416,94" fill="url(#ds-fill)"/>
      <polyline points="${p}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="416" cy="${d.at(-1)[1]}" r="3.5" fill="currentColor"/>
    </svg><div class="ds-row"><span>${s[0][0]}</span><span>${s.at(-1)[0]}</span></div>`}function we(e){const t=[],s=[],a=e.medians;e.roe>a.roe?t.push(`加权净资产收益率比样本中位数高 ${g(e.roe-a.roe)} 个百分点，同期每单位净资产创造了更多利润。`):s.push("加权净资产收益率没有超过样本中位数，需结合行业利润率和资产周转效率判断。"),e.debt<a.debt?t.push(`总资产中负债占 ${E(e.debt)}，低于样本中位数 ${E(a.debt)}。公司对负债的依赖相对较小。`):s.push(`资产负债率为 ${E(e.debt)}，不低于样本中位数。还要核对短期借款、到期债务和手头现金。`),e.cash_ratio>=1?t.push(`经营活动净流入 ${C(e.cash)}，相当于合并净利润的 ${g(e.cash_ratio)} 倍。`):s.push(`每 1 元合并净利润只对应 ${g(e.cash_ratio)} 元经营现金净流入。留意应收款和存货是否增加。`);const n=`扣除非经常性损益后，净利润为 ${C(e.core)}，同比${I(e.growth)}。`;e.growth>0?t.push(n):s.unshift(n),e.sales_growth<0&&s.push(`营业总收入同比${I(e.sales_growth)}，后续要看订单和售价能否企稳。`),e.note?.text&&s.push(c(e.note.text)),t.length||t.push(`归母净利润和扣非净利润均为正，经营活动也带来 ${C(e.cash)}净现金流。各项指标只达到基本门槛，仍需观察。`);const o=i=>i.map(d=>`<li>${d}</li>`).join("");return`<div class="ds-columns">
    <div><h3>为什么入选</h3><ul>${o(t)}</ul></div>
    <div><h3>需要留意</h3><ul>${o([...s,c(e.risk)])}</ul></div>
  </div>`}function te(e,t=!1){if(!B(e))throw Error("Incomplete profile");const s=(e.code.startsWith("6")?"sh":"sz")+e.code,a=e.period.slice(0,4)+" 年"+(ge[e.period.slice(5)]||"截至 "+e.period),n=[20,60].filter(i=>e.prices.length>i),o=/^https:\/\/static\.cninfo\.com\.cn\/finalpage\/[\d-]+\/\d+\.pdf(#page=\d+)?$/i.test(e.note?.url)?R(e.note.url,"财报原文"):R("https://www.cninfo.com.cn/new/disclosure/stock?stockCode="+e.code+(e.org?"&orgId="+encodeURIComponent(e.org):""),"公司公告");return`<article class="ds-sheet">
    <div class="ds-top">
      <div class="ds-intro">
        <div class="ds-label">${e.day}　·　${c(e.industry)}　/　${s.toUpperCase()}</div>
        <h2>${c(e.name)}</h2>
        <p>${a}，营业总收入 ${C(e.revenue)}，同比${I(e.sales_growth)}。归母净利润 ${C(e.profit)}，扣非净利润同比${I(e.growth)}。</p>
        <small>财报披露于 ${e.notice}${e.financials_as_of<e.day?"　·　沿用 "+c(e.financials_as_of)+" 的财报筛选数据":""}</small>
        ${t?`<button type="button" class="cr-open" data-company="${e.code}">查看${c(e.name)}最新档案 →</button>`:""}
      </div>
      <div class="ds-trend">
        <div class="ds-row"><span>收盘走势 · 前复权</span>
          <div>${n.map(i=>`<button type="button" data-span="${i}" aria-pressed="${i===n.at(-1)}">${i} 日</button>`).join("")}</div></div>
        <div class="ds-price" aria-live="polite">${D(e.prices,n.at(-1))}</div>
      </div>
    </div>
    <dl class="ds-stats">${ee.map(([i,d,p])=>`<div><dt>${d}</dt><dd>${g(e[i],2,p)}</dd>
      <dd>样本中位数 ${g(e.medians[i],2,p)}</dd></div>`).join("")}</dl>
    ${we(e)}
    <details><summary>怎么选的？　${e.pool} 家样本中，${e.coverage} 家可比，${e.eligible} 家达标</summary>
      <p>只看预选的 A 股非金融企业。取最新已披露财报中可比公司最多的同一报告期，至少覆盖一半样本。剔除带风险警示或退市标记、数据缺失或财报过旧的公司。通常采用期末距筛选日不超过 155 天的财报，三季报可放宽至 215 天，覆盖年报披露期。</p>
      <p>归母净利润、扣非净利润、经营现金流净额和加权净资产收益率都要为正。经营现金流净额至少是合并净利润的 0.8 倍，资产负债率不超过 65%。</p>
      <p>在同一期样本中按相对排名计分。经营现金流与净利润之比占 30%（超过 2 倍按 2 倍算），低负债占 30%，加权净资产收益率占 25%，扣非净利润同比增速占 15%。跨行业比较会受商业模式影响。</p>
      <p>${e.rule?"以上为初筛。还需通过五年现金、分红、同行与估值复核，同一财报期最多新增一次。":"早期规则跳过最近 5 期已介绍的公司，取剩余最高分。这条记录没有追溯应用新条件。"}</p>
    </details>
    <footer class="ds-row"><div>${o} ${R("https://emweb.securities.eastmoney.com/PC_HSF10/NewFinanceAnalysis/Index?type=web&code="+s.toUpperCase(),"东方财富财务数据")} ${R("https://gu.qq.com/"+s,"腾讯行情")}</div>
      <span>收盘后更新，仅供研究。过往表现不代表未来。</span></footer>
  </article>`}const se={watch:"今天没有新达标的公司。可在长期严选中查看持续跟踪的企业。",research_pending:"长期复核资料尚未齐全，暂停新增，等待补采。",insufficient:"本期可比财报不足或没有公司通过筛选。",price_pending:"还没拿到完整的收盘行情，等待下一次采集。",cooldown:"达标的公司最近 5 期都已介绍，本期暂缺。",unavailable:"本期公司数据暂时不可用。"};function _e(e,t,s){if(!t||t.batch_id!==s?.batch_id||!M(t.day)||t.day!==s.meta.market_dates.CN||!Array.isArray(t.issues))throw Error("Unmatched profile batch");const a=t.status==="ready";if(a&&t.issues[0]?.day!==t.day)throw Error("Unmatched profile day");const n=t.issues.filter(p=>B(p)&&p.day<t.day);if(a){if(!B(t.issues[0]))throw Error("Incomplete issue");n.unshift(t.issues[0])}e.innerHTML=`<div class="ds-bar ds-row"><strong>好公司研究库 <span>／ 长期复利</span></strong>
    <div class="cr-nav" role="group" aria-label="好公司研究库">
      <button type="button" data-study="screen">长期严选</button>
      <button type="button" data-study="plan">资产配比</button>
      <button type="button" data-study="daily">每日一股</button>
      <button type="button" data-study="cards">公司档案</button>
      <button type="button" data-study="track">入选跟踪</button>
    </div></div>
    <div class="cr-daily"><div class="cr-issue">
    ${n.length>1||!a&&n.length?`<select aria-label="选择往期公司"><option value="">${a?"本期 · "+c(n[0].name):"查看往期"}</option>
      ${n.map((p,r)=>a&&!r?"":`<option value="${r}">${p.day} · ${c(p.name)}</option>`).join("")}</select>`:""}</div>
    ${a?"":`<p role="status">${t.day}　${c(se[t.status]||se.unavailable)}</p>`}
    <div class="ds-body"></div></div><div class="cr-content" hidden></div>`;const o=e.querySelector(".ds-body"),i=p=>{const r=n[p];o.innerHTML=r?'<p class="cp-tag">'+(r.rule?"长期严选 · 首次达标研究":"早期规则档案 · 未按新条件入选")+"</p>"+te(r,t.library?.cards?.some(m=>m.code===r.code)):"";for(const m of o.querySelectorAll("[data-span]"))m.onclick=()=>{for(const b of o.querySelectorAll("[data-span]"))b.setAttribute("aria-pressed",String(b===m));o.querySelector(".ds-price").innerHTML=D(r.prices,Number(m.dataset.span))}},d=e.querySelector("select");d&&(d.onchange=()=>i(d.value||(a?0:-1))),a&&i(0),ve(e,t,s)}export{D as priceChart,te as profileHTML,_e as renderDailyStock};
