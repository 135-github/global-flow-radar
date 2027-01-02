import {businessCall,priceCall} from "../investment.js";
import {indexPosition} from "../fundCheck.js";
import {paths} from "../fundPaths.js";
import {historyWindow,review,stress,trendEvidence} from "../valueLab.js";
import {lookThrough} from "../compound.js";
import {escHtml as h} from "../format.js";
import {loadDailyStock,loadDiscovery} from "../data.js";
import {reference,today} from "../fundBook.js";
import {button,statusText,money} from "./fundResearchView.js";
import {markets,research,weights,dimensions,usable,low,universe,assess,lanes,nextDeposit,fresh,participation,valuationReadout,directoryStatus} from "../discovery.js";

const num=(v,d=2,s="")=>Number.isFinite(v)?v.toFixed(d)+s:"—";
const pct=v=>num(v,1,"%");
const link=(url,label)=>`<a rel="noopener noreferrer" target="_blank" href="${h(url)}">${h(label)} ↗</a>`;
const toggle=(key,title,on=false)=>`<button type="button" data-lens="${key}" aria-pressed="${on}">${title}</button>`;
const tag=(s,on=true)=>`<span class="dr-tag${on?" is-ok":""}">${s}</span>`;
const metric=(title,v)=>`<div><small>${title}</small><b>${v}</b></div>`;
const none=t=>`<p class="dr-empty" role="status">${t}</p>`;
const visit=(code,name)=>`<button type="button" class="dr-jump" data-visit="${code}">${h(name)} →</button>`;
const tabs={companies:"好公司",funds:"基金优选",map:"估值地图",future:"看未来",deposit:"下一笔"};
const flags={quality:"盈利质量",cheap:"同行折价",dividend:"持续派息",strict:"原库严选",ownLow:"自身低位",trap:"折价有风险",candidate:"四项通过"};
const heading=(title,sub)=>`<div class="fd-section-title"><h2>${title}</h2><small>${sub}</small></div>`;
const state={focus:"",onlyOpen:false,filters:false,limit:10,tab:"companies",q:"",flags:new Set(),order:"combined",fund:"watch",open:"",budget:100,targets:lanes.map(l=>l[2])};

function supporting(title,html){
  return window.matchMedia("(max-width:940px)").matches
    ? `<details class="dr-support"><summary>${title}</summary>${html}</details>`:html;
}
const lab={years:5,field:"pe",shock:20,discount:20};
function historyChart(win,key){
  const rows=win.points,values=rows.map(r=>r[key]),max=Math.max(...values),median=win[key].median;
  const min=Math.min(...values.filter(Boolean)),span=max-min;
  const y=v=>span?100-90*(v-min)/span:55,x=i=>i*480/(rows.length-1);
  const path=values.map((v,i)=>v?`${values[i-1]?"L":"M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`:"").join(" ");
  const read=i=>`${rows[i].day||"缺月"}　${num(values[i],2," 倍")}`;
  const index=values.findLastIndex(v=>v);
  return `<div class="vl-chart" data-history="${key}">
    <div class="fd-pair"><b>历史中位 ${num(median,2)} 倍</b><output data-read>${read(index)}</output></div>
    <div class="vl-plot">
      <svg viewBox="0 0 480 110" preserveAspectRatio="none" aria-hidden="true">
        <path stroke="currentColor" stroke-opacity=".45" stroke-dasharray="4 5" d="M0 ${y(median)}H480"/>
        <path stroke="currentColor" fill="none" vector-effect="non-scaling-stroke" stroke-width="2.2" stroke-linejoin="round" d="${path}"/>
      </svg><i style="left:${x(index)/4.8}%"></i>
      <input aria-label="逐月查看历史倍数" aria-valuetext="${read(index)}" type="range" data-scrub min="0" max="${rows.length-1}" value="${index}">
    </div>
    <div class="fd-pair"><small>区间 ${num(min)} – ${num(max)} 倍</small><small>虚线为中位数 · 拖动查看</small></div>
  </div>`;
}
function scenario(c,win){
  const result=stress(c,win,lab.shock,lab.discount);
  if(!result)return "经营质量未通过、财报不全或存在风险提示，暂不计算参考线。";
  return `<span>压力试算 · 非目标价</span><strong>${num(result.line)} 元</strong>
    <span>相对收盘价 ${result.change>0?"+":""}${pct(result.change)}</span>
    <small>留出折扣前，按盈利为 ${num(result.earnings)} 元，按净资产为 ${num(result.book)} 元。两项取低。</small>`;
}
function labBody(c){
  const win=c.windows[lab.years],risks=c.risks;
  const controls=(name,key,values,unit)=>`<label>${name}<select data-model="${key}">${values.map(n=>`<option value="${n}" ${lab[key]===n?"selected":""}>${n}${unit}</option>`).join("")}</select></label>`;
  const warnings=!c.qualityReady?"财报或同行资料不足，暂不能排查经营风险。":risks.length?risks.join("。")+"。":
    c.quality?"已核对扣非、回款、资本开支、债务与分配。仍需留意行业变化和未来盈利。":c.reasons.join("、")+"。";
  return `<div class="vl-layout">
    <div><div class="vl-knobs">
      ${controls("对照区间","years",[3,5]," 年")}
      <label>估值指标<select data-model="field"><option value="pe">市盈率</option><option value="pb" ${lab.field==="pb"?"selected":""}>市净率</option></select></label></div>
      ${win?`<div class="vl-stats">${["pe","pb"].map(k=>`<span>${k.toUpperCase()} 分位 <b>${pct(win[k].rank)}</b> · ${win[k].n} 月</span>`).join("")}</div>${historyChart(win,lab.field)}`:
        none("有效月份不足或当前价格不可比。可切换区间，银行等金融企业需单独评估。")}
    </div>
    <div><b>${c.trap?"折价背后的风险":"经营风险排查"}</b>
      <p>${h(warnings)}</p>
      ${win&&c.quality&&!risks.length?`<div class="vl-knobs">${controls("盈利下降","shock",[0,10,20,30,40,50],"%")}${controls("另留安全边际","discount",[0,10,15,20,25,30,40,50],"%")}</div>`:""}
      ${win?`<div class="vl-stress" data-stress aria-live="polite">${scenario(c,win)}</div>`:""}
    </div></div>
    <details class="vl-notes"><summary>数据来源与计算方法</summary>按已结束月份的沪深300联接净值日期取月末估值。正倍数中不高于当前值的占比即分位，每项要求至少八成月份有效且最近两月有值。缺失及非正值留空。折价提示沿用五年窗口。${link("https://data.eastmoney.com/gzfx/","估值来源")}
    <br>参考线按当前每股盈利和每股净资产分别乘以各自的历史、同行中位数中较低者。只下调盈利，按两种结果较低者再打折。假设净资产不变，仅用于压力测试，不能据此确定买价。</details>`;
}
function labPanel(c){
  const title=c.trap?"有折价，先查经营风险":c.candidate?"四项条件均通过":c.ownLow?"两项估值处于自身低位":c.history?"历史估值与安全边际":"历史估值与数据要求";
  return `<details class="vl-panel" data-lab="${c.card.code}"><summary>${title}<span>查看依据与试算</span></summary>
    <div data-model-body>${labBody(c)}</div></details>`;
}
function valueMap(companies){
  const eligible=companies.filter(c=>c.history);
  const low=eligible.filter(c=>c.ownLow).sort((a,b)=>Number(b.candidate)-Number(a.candidate)||Number(a.trap)-Number(b.trap));
  const row=c=>{
    const gaps=[!c.quality&&"经营",!c.dividend&&"分红",!c.cheap&&"同行折价"].filter(Boolean);
    return `<div class="vl-row"><button class="dr-jump" data-find-company="${c.card.code}">${h(c.card.name)} →</button>
      <span>PE ${pct(c.history.pe.rank)}　PB ${pct(c.history.pb.rank)}</span><small>${c.trap?"风险待查 · ":""}${gaps.length?"未通过 "+gaps.join("、"):"四项通过"}</small></div>`;
  };
  return `${heading("企业估值 · 与自己比",`可比 ${eligible.length} / ${companies.length} 家`)}
    <p>五年内市盈率、市净率分位均在最低两成的有 ${low.length} 家。其中经营、派息和同行折价也通过的有 ${low.filter(c=>c.candidate).length} 家。点公司名核对原因与基金路径。</p>
    <div class="vl-list">${low.map(row).join("")||none("当前没有可确认的双低企业。")}</div>`;
}
function basketEvidence(companies,code){
  const t=trendEvidence(companies,code);
  if(!t.valid)return `<p class="vl-note">可比样本 ${t.n} 家，覆盖目标 ETF ${pct(t.weight)}。不足 3 家或 10% 时保留假设，暂不判断。</p>`;
  return `<details class="vl-trend"><summary>${t.count} / ${t.n} 家扣非增长且经营现金净流入</summary>
    <p>${h(t.day)} 目标 ETF 前十名中，可比样本占净值 ${pct(t.weight)}。${h(t.period)} 扣非盈利、同比增长且经营现金净流入的有 ${t.count} 家。</p>
    <small>历年扣非盈利且增长、经营现金超过资本开支的家数</small>
    <div class="vl-years">${t.yearly.map(a=>`<span>${a.year}<i style="--fraction:${a.count*100/t.n}%"></i>${a.count} / ${t.n}</span>`).join("")}</div>
    <div class="vl-names">${t.sample.map(c=>`<button class="dr-jump" data-find-company="${c.card.code}">${h(c.card.name)}</button>`).join("")}</div></details>`;
}

function modelInput(el,companies){
  const box=el.closest("[data-lab]");
  const c=companies.find(c=>c.card.code===box.dataset.lab);
  const key=el.dataset.model;
  if(key){
    lab[key]=key==="field"?el.value:Number(el.value);
    if(key==="shock"||key==="discount"){
      box.querySelector("[data-stress]").innerHTML=scenario(c,c.windows[lab.years]);
    }else{
      box.querySelector("[data-model-body]").innerHTML=labBody(c);
      box.querySelector(`[data-model="${key}"]`).focus({preventScroll:true});
    }
  }else{
    const i=el.valueAsNumber,row=c.windows[lab.years].points[i];
    const text=`${row.day||"缺月"}　${num(row[lab.field],2," 倍")}`;
    el.setAttribute("aria-valuetext",text);
    box.querySelector("[data-read]").textContent=text;
    box.querySelector(".vl-plot i").style.left=100*i/Number(el.max)+"%";
  }
}
function priceView(c){
  const v=valuationReadout(c);
  if(!v)return `<strong>暂不判断</strong><p>${c.financial?"金融行业需要不同的估值方法。":"缺少有效股价、正估值倍数或足够的同行样本。请核对披露日期。"}</p>`;
  const gap=n=>Math.abs(n)<.05?"与同行中位接近":`比同行中位${n<0?"低":"高"} ${pct(Math.abs(n))}`;
  return `<strong>${v.label}</strong>
    <p>收盘 ${num(v.close)} 元。市盈率 ${num(v.pe,1)} 倍，${gap(v.peGap)}。市净率 ${num(v.pb,1)} 倍，${gap(v.pbGap)}。</p>
    ${c.history?`<small>自身五年分位　PE ${pct(c.history.pe.rank)} · PB ${pct(c.history.pb.rank)}</small>`:"<small>五年历史暂不可比</small>"}
    ${supporting("盈利下降会怎样",`<small>若盈利下滑 20% 而股价不变，市盈率将升至 ${num(v.stress,1)} 倍，当前同行中位为 ${num(v.peMedian,1)} 倍。折价也可能源于盈利下滑。</small>`)}`;
}
function lastingView(c){
  if(!c.qualityReady)return `<strong>${c.financial?"金融企业需单独评估":"证据不足，暂不判断"}</strong><p>${c.financial?"实业公司的负债和现金流门槛不适用。":"需要连续五年年报、当期财报和可比同行数据。"}</p>`;
  const t=c.current, label=c.quality?(c.dividend?"经营和派息均通过":"经营通过，派息未过筛"):"经营未过筛，继续观察";
  const reasons=c.reasons;
  return `<strong>${label}</strong>
    <p>五年内，归母与扣非同为正 ${c.profit} 年，经营现金覆盖利润 ${c.cash} 年，现金派息 ${c.paid.length} 年。</p>
    ${supporting("经营风险与负债",`<small>${reasons.length?"优先核查 "+reasons.slice(0,2).join("、")+"。":`五年净资产收益率中位 ${pct(c.median)}，最新资产负债率 ${pct(t.debt)}。`}${h(c.card.risk||"")}</small>`)}`;
}
function agencyLink(entry,code) {
  if(paths[code]?.external||!entry)return link("https://fund.eastmoney.com/"+code+".html","基金档案 · 本批无代销名录");
  const title=!entry?"核查代销名录":entry.state==="remark"?"名录有备注，需核对":"蚂蚁基金在列";
  return link("https://www.efunds.com.cn/fund/"+code+"/saleschannel.xlsx",title+(entry?" · "+entry.day.slice(5):"")+" (表格)");
}
function pathView(route){
  const {fund:f,link:l,market:m,directory,row,i,exact,etf}=route;
  const pieces=route.detail?[
    route.detail.via>0?`通过 ETF ${h(etf)} 折算 ${num(route.detail.via,2,"%")}`:"",
    route.detail.direct>0?`直接持股 ${num(route.detail.direct,2,"%")}`:""
  ].filter(Boolean).join("，"):"";
  const channel=exact?statusText(row):row?"资料不符，需复核":"交易页查额度";
  return `<div class="dr-path" data-path="${f.code}">
    <strong>${h(f.name)}</strong>
    <div class="dr-identity"><b>${f.code}</b>${tag(channel,route.allowed)}</div>
    <p>${h(l.day)} ${route.detail?`${pieces}。`:`目标 ETF ${h(etf)} 中占 ${num(l.weight,2,"%")}。`}${route.exposure&&(!route.detail||(route.detail.via&&route.detail.direct))?`折算到场外基金约占 ${num(route.exposure,2,"%")}。`:""}${m?`指数市盈率 / 市净率历史分位 ${pct(m.peRank)} / ${pct(m.pbRank)}，${low(m)?"均处于历史低位":"未同时进入最低两成"}。`:"未收录这个指数的历史估值，无法判定高低。"}</p>
    <div class="dr-path-actions">${button("copy:"+f.code,"复制代码")}${button(i<0?"sample:"+f.code:"edit:"+i,"核对申购")}</div>
    <small>${agencyLink(directory,f.code)} · ${route.detail?button("compound:"+f.code,"查持仓"):f.code===l.code?visit(f.code,"查基金"):link("https://www.efunds.com.cn/fund/"+f.code+".shtml","查份额")}</small>
  </div>`;
}
function answers(c,paths){
  const route=paths[0];
  return `<div class="dr-answers" data-answer="${c.card.code}">
    <section><h3>值得长期持有吗</h3><p class="ia-call">${h(businessCall(c,route?.exposure))}</p>${lastingView(c)}</section>
    <section><h3>现在价格合理吗</h3>${priceView(c)}</section>
    <section><h3>通过哪只基金参与</h3>
      ${route?pathView(route):`<strong>暂未匹配</strong><p>当前可核对的基金持仓里没有找到这家公司。其他持仓仍可能包含它。</p>`}
      ${paths.length>1?`<details><summary>另有 ${paths.length-1} 个相关份额</summary>${paths.slice(1).map(pathView).join("")}</details>`:""}
      ${route?`<small>只计算报告中列出的持仓，未列出的部分仍可能持有。当天能否申购和限额请核对购买页。</small>`:""}
    </section>
  </div>`;
}
function spotlight(list,paths){
  if(!list.length)return "";
  const focus=list.find(c=>c.card.code===state.focus)||list[0];
  const pos=list.indexOf(focus);
  return `<div class="dr-spot" data-spot>
    <div class="dr-switch">
      <select aria-label="切换研究公司" data-choice>${list.map(c=>`<option value="${c.card.code}" ${c===focus?"selected":""}>${h(c.card.name)}　${h(c.card.code)}</option>`).join("")}</select>
      <button type="button" class="dr-jump" data-evidence="${focus.card.code}">查依据 ↓</button>
      ${list.length>1?`<button type="button" class="dr-jump" data-cycle="${list[(pos+1)%list.length].card.code}">下一家 →</button>`:""}
    </div>
    <div aria-live="polite">${answers(focus,paths(focus))}</div>${labPanel(focus)}</div>`;
}

function companyDetail(c){
  const {card:r,current:t}=c, p=r.multiples?.pe,b=r.multiples?.pb;
  const ann=r.annual||[], y=r.quality?.roe;
  const checks=[
    [c.quality,"经营",c.financial?"金融企业的资本结构特殊，当前不套用实业指标。":!c.qualityReady?"关键报表或同行数据不足、数据过期或样本不适用。":
      `五年盈利 ${c.profit} 年，经营现金覆盖利润 ${c.cash} 年，自由现金流为正 ${ann.filter(a=>a.cash>a.capex).length} 年。同期 ROE ${pct(y?.value)}，同行中位 ${pct(y?.median)}。本期扣非 ${num(t.core/1e8)} 亿，经营现金 ${num(t.cash/1e8)} 亿。`],
    [c.cheap,"估值",`市盈率 ${num(r.pe)} 倍，同行中位 ${num(p?.median)} 倍（${p?.n||0} 家）。市净率 ${num(r.pb)} 倍，同行中位 ${num(b?.median)} 倍（${b?.n||0} 家）。`],
    [c.dividend,"派息",`已实施年份 ${c.paid.join("、")||"暂缺"}。五年自由现金覆盖分配及付息 ${num(c.coverage,2," 倍")}，近一年估算派息率 ${pct(c.payout)}。`]
  ];
  return `<div class="dr-expand">
    <div class="dr-metrics">${metric("五年 ROE 中位",pct(c.median))}${metric("资产负债率",pct(t?.debt))}${metric("扣非同比",pct(t?.growth))}${metric("税前股息率",pct(c.y))}</div>
    ${checks.map(([ok,label,desc])=>`<p>${tag(label+(ok?"通过":"未达标或证据不足"),ok)} ${desc}</p>`).join("")}
    <details><summary>逐年财报与派息 · 金额单位为亿元</summary>
      ${ann.map(a=>`<p><b>${a.year}</b>　归母 ${num(a.profit/1e8)} · 扣非 ${num(a.core/1e8)} · ROE ${pct(a.roe)}<br>经营现金 ${num(a.cash/1e8)} · 资本开支 ${num(a.capex/1e8)} · 分配与付息 ${num(a.distributions/1e8)}</p>`).join("")||"缺少年度数据"}
      <p>除息日与每股税前现金（元）</p>${(r.dividends?.events||[]).filter(e=>e.cash>0).map(e=>`<small>${h(e.day)}　${num(e.cash,3)} ${e.split?"同期有送转":""}</small>`).join(" · ")||"暂缺"}
    </details>
    <p><b>需要留意</b>　${h(r.risk)}</p>
    <b>哪些场外基金能间接接触它</b>
    ${c.routes.map(t=>`<div class="fd-pair">${button("compound:"+t.fund.code,h(t.fund.name)+" · "+t.fund.code)}<small>${h(t.link.day)} ${t.exposure?"场外折算 "+num(t.exposure,2,"%"):"仅目标 ETF "+num(t.link.weight,2,"%")}</small></div>`).join("")||"<p>披露样本中暂未匹配，其他持仓仍可能包含它。</p>"}
    <div class="fd-actions">${c.original?`<a href="#/tab/overview?section=daily-stock&company=${r.code}">查完整档案 →</a>`:""}
    ${link("https://data.eastmoney.com/stockdata/"+r.code+".html","东财公开资料")}
    ${link("https://www.cninfo.com.cn/new/fulltextSearch?keyWord="+r.code,"查公司公告")}</div></div>`;
}
function companyList(companies){
  const term=state.q.normalize("NFKC").trim().toLowerCase();
  const paths=c=>c.routes.filter(r=>(!state.onlyOpen||r.allowed)&&(!/^\d{6}$/.test(term)||term===c.card.code||r.fund.code===term));
  const list=companies.filter(c=>{
    if(![...state.flags].every(k=>c[k]))return false;
    const links=paths(c);
    if(state.onlyOpen&&!links.length)return false;
    return [c.card.name,c.card.code,c.card.industry,c.card.board,...links.flatMap(r=>[r.fund.code,r.fund.name])].join(" ").normalize("NFKC").toLowerCase().includes(term);
  });
  const priority=c=>Number(c.combined)*10+Number(c.quality)*3+Number(c.dividend)+Number(c.cheap);
  const key=c=>({combined:priority(c),roe:c.median,yield:c.y,discount:c.card.pe>0&&c.card.multiples?.pe?.median>0?
    1-c.card.pe/c.card.multiples.pe.median:null})[state.order]??-Infinity;
  list.sort((a,b)=>key(b)-key(a)||a.card.code.localeCompare(b.card.code));
  return `${spotlight(list,paths)}<div class="fd-section-title"><b>匹配 ${list.length} / ${companies.length} 家</b>
    <small>同时满足所选条件 · 展开看依据</small></div>
    ${list.slice(0,state.limit).map(c=>`<details class="dr-company" data-stock="${c.card.code}">
      <summary><span><b>${h(c.card.name)}</b> <small>${h(c.card.code)} · ${h(c.card.industry)}</small></span>
      <span class="dr-badges">${c.combined?tag("三项通过"):Object.keys(flags).slice(0,3).filter(k=>c[k]).map(k=>tag(flags[k])).join("")||tag(c.financial?"金融另评":c.qualityReady?"继续观察":"缺同口径财报",false)}</span>
      <span class="dr-numbers"><span>市盈率 <b>${num(c.card.pe,1)}</b></span><span>股息 <b>${pct(c.y)}</b></span></span></summary>
      <div data-financial></div></details>`).join("")||none(state.onlyOpen?"没有匹配到今天已在本机确认可申购或有限额的份额。取消勾选可查候选，核实后再记录。":"没有匹配的企业。可尝试别的条件，基金代码仅覆盖已关联的季报前十大持仓。")}${list.length>state.limit?`<button type="button" class="ctrl-btn" data-more>再看 ${Math.min(10,list.length-state.limit)} 家</button>`:""}`;
}
function filterCount(){
  const n=state.flags.size+Number(state.onlyOpen)+Number(state.order!=="combined");
  return n?" · "+n:"";
}
function companyPage(companies,stock){
  const total=k=>companies.filter(c=>c[k]).length;
  return `<div class="dr-search"><input type="search" placeholder="搜公司、行业或基金代码" aria-label="搜索企业或关联基金" value="${h(state.q)}" data-company-search>
      <button type="button" class="ctrl-btn" data-filter-toggle aria-expanded="${state.filters}">筛选<span data-filter-count>${filterCount()}</span></button></div>
    <div class="dr-options" ${state.filters?"":"hidden"}>
    <div class="dr-chips">${Object.keys(flags).map(k=>toggle(k,flags[k]+" "+total(k),state.flags.has(k))).join("")}</div>
    <div class="dr-tools"><select aria-label="公司排序" data-ranking>${Object.entries({combined:"综合条件优先",roe:"五年 ROE 高优先",yield:"股息率高优先",discount:"市盈率折价大优先"}).map(([k,v])=>`<option value="${k}" ${k===state.order?"selected":""}>${v}</option>`).join("")}</select></div>
    <label class="dr-only"><input type="checkbox" data-only-open ${state.onlyOpen?"checked":""}>仅看今日已核实可购的关联份额</label></div>
    <div class="dr-results" data-company-list>${companyList(companies)}</div>
    <details class="dr-method"><summary>三项条件怎样判定 · ${total("combined")} 家同时通过</summary>
      <p>财报期 ${h(stock?.library?.period||"本批无数据")}。盈利质量要求连续五年归母与扣非盈利，净资产收益率（ROE）中位数至少 10%，经营现金覆盖利润至少三年，扣减资本开支后至少四年及最近一年为正。本期经营现金与扣非利润为正，扣非降幅不超过 15%，负债率不超过 60%，ROE 不低于同行中位。</p>
      <p>同行折价要求正市盈率比同行中位低至少 20%，正市净率不高于同行中位。每项剔除自身，至少五个可比样本。折价可能反映经营风险。</p>
      <p>持续派息要求过去五个完整自然年都有现金除息，五年自由现金覆盖分配与付息，最近一年自由现金为正。税前股息率乘市盈率估算派息率，需大于 0 且不超过 85%，已知特别分红另核。</p>
      <p>自身低位要求两个估值分位同时不超过 20%。四项通过还要求经营质量、持续派息与同行折价达标。同行折价或自身低位同时触发经营风险时，单列复核。</p>
      <p>银行、保险、券商等单独看。原库严选沿用独立规则，只对核心研究库评估。扩展样本取目标 ETF 季报前十名中的 A 股。数据来自东财公开财报、估值与分红记录。历史派息不保证将来分红。</p>
      <a href="#/tab/overview?section=daily-stock">原库严选与入选表现 →</a></details>`;
}

function fundAction(fund,book){
  const i=book.rows.findIndex(r=>r.code===fund.code);
  return `<div class="fd-actions">${button("journey:0:"+fund.code,"投资建议")}${button(i<0?"sample:"+fund.code:"edit:"+i,i<0?"加入清单核对":"核对申购与费率","btn-primary")}${button("copy:"+fund.code,"复制代码")}
    ${fund.group==="short"?"":button("compound:"+fund.code,"穿透持仓")}
    ${link("https://www.efunds.com.cn/fund/"+fund.code+".shtml","基金详情")}
    ${link("https://fund.stockstar.com/funds/f10/fundbuy_"+fund.code+".html","查代销")}</div>`;
}
function fundRow(a,book){
  const {fund:f,nav,pos,points,m,mine,total,sample,covered}=a;
  const [key,,why,risk]=research[f.code];
  return `<details class="dr-fund" data-share="${f.code}" ${state.open===f.code?"open":""}>
    <summary><span><b>${h(f.name)}</b><small>${f.code} · ${mine?statusText(mine):"交易页查额度"} · ${a.same.length?"同指数已有 "+a.same.length+" 笔":"本机未记同指数持仓"}</small></span>
    ${tag(a.ready?"优先复核":a.watch?"低位观察":m?"常规跟踪":"仅作对照",a.watch)}</summary>
    <div class="dr-expand"><p>${why}</p><p><b>风险</b>　${risk}</p>
    ${key?`<p>${markets[key]} · PE 分位 ${pct(m?.peRank)} · PB 分位 ${pct(m?.pbRank)}　${link("https://baifenwei.com/index/"+key+"/","估值")}</p>`:""}
    <div class="dr-metrics">${metric("近一年累计",pct(nav?.year?.total))}${metric("一年最大回撤",pct(nav?.year?.drawdown))}${metric("近三年累计",pct(nav?.three?.total))}${metric("三年最大回撤",pct(nav?.three?.drawdown))}</div>
    <small>${nav?"截至 "+h(nav.day)+" · 天天基金披露的日涨幅连乘，按净值日计算，非持有收益。":"没有可用的近期净值历史。"} ${link("https://fundf10.eastmoney.com/jjjz_"+f.code+".html","核对净值")}</small>
    ${pos?`<details><summary>目标 ETF ${pos.etf} · ${h(pos.day)} 前十大持仓</summary>
    <p>占目标 ETF 当期净值的比例，联接基金和最新实际仓位会有差别。</p>
    ${pos.top.map(p=>`<div class="fd-pair">${p.code.length===6?`<button class="dr-jump" type="button" data-find-company="${h(p.code)}">${h(p.name)} →</button>`:h(p.name)}<span>${h(p.code)}　${num(p.weight,2,"%")}</span></div>`).join("")}
    ${link("https://fundf10.eastmoney.com/ccmx_"+pos.etf+".html","持仓来源")}</details>`:"<p>本期没有可用的目标 ETF 前十大披露。</p>"}
    ${f.group==="short"?"<p>债券单独考察期限与利率风险，不参加股票评分。</p>":`<details><summary>研究评分 · ${total==null?"证据不足，暂不合计":num(total,1)+" / 100"}</summary>
      <p>可用财报覆盖前十中的 ${sample.length} 家，占目标 ETF 净值 ${pct(covered)}。样本无法代表全部持仓。</p>
      ${points.map((v,i)=>`<div class="fd-pair"><span>${dimensions[i]}</span><b>${v==null?"未计算":num(v,1)} / ${weights[i]}</b></div>`).join("")}
      <p>估值按 PE、PB 平均分位反向换算。经营与趋势按已覆盖权重计算质量达标、当期扣非增长且五年末高于期初的比例，至少覆盖 5 家和净值 20%。三年回撤达 60% 或年费与跟踪误差合计达 3% 时对应项降至零，区间按直线折算。已有同指数持仓时互补项为零，申购限额计半分，暂停计零。</p>
      <p>各项均有数据、总分至少 70、低位观察、存在质量达标企业且已核实开放时列为优先复核。示例权重未经回测，不代表预期收益。</p></details>`}
    <p>${agencyLink(a.directory,f.code)}　当天申购与限额请在销售平台核对。</p>
    ${["sp","nas"].includes(f.group)?button("compound:us","对照标普与纳指持仓"):""}
    ${fundAction(f,book)}
    </div></details>`;
}
function fundPage(assessments,book){
  const items=assessments.filter(a=>state.fund==="one"?a.fund.code===state.open:state.fund==="all"||a[state.fund]);
  return `${heading("从指数找到场外份额","先选用途，再比较成本")}
    <div class="dr-chips">${Object.entries({watch:"低位观察",ready:"优先复核",all:"全部研究"}).map(([k,t])=>toggle(k,t+" "+assessments.filter(a=>k==="all"||a[k]).length,state.fund===k)).join("")}</div>
    <p>低位观察要求指数市盈率与市净率分位都不高于 20%，并有近期一年基金表现。展开核对回撤、持仓和七项评分。申购以个人渠道当天为准。</p>
    ${items.map(a=>fundRow(a,book)).join("")||none("目前没有符合此条件的基金。缺资料时保留空缺，可在全部研究里查看原因。")}`;
}

const macro=[
  ["中国",11.71,"302400/msci-china-index?tab=performance","510300"],
  ["欧洲",16.56,"990500/msci-europe-index","513030"],
  ["日本",18,"939200/msci-japan-index","513520"],
  ["美国",23.13,"984000/msci-usa-index","SPY"]
];
function mapPage(data,latest,companies){
  const rows=Object.keys(markets).map(key=>({key,m:key==="hl100"?indexPosition(data,"lowvol"):usable(data,"markets",key)}))
    .sort((a,b)=>(a.m?.peRank??101)-(b.m?.peRank??101));
  return `${heading("价格处在什么位置","历史分位 · 0 至 100%")}
    <p>两项分位都在最低两成，优先检查盈利和回款。都在最高两成，先暂停额外投入。选择「投资建议」查看对应基金和复查条件。</p>
    <div class="dr-grid">${rows.map(({key,m})=>{
      const code=key==="hl100"?"021550":Object.keys(research).find(c=>research[c][0]===key);
      return `<article><div class="fd-pair"><b>${markets[key]}</b>${m?tag(priceCall(m),low(m)):"本批无有效估值"}</div>
      ${m?["pe","pb"].map(k=>`<div class="dr-meter"><span>${k.toUpperCase()} ${num(m[k])}</span><i><em style="width:${m[k+"Rank"]}%"></em></i><b>${pct(m[k+"Rank"])}</b></div>`).join("")+`<small>${h(m.day)} · 历史自 ${h(m.start)}</small>`:""}
      <div class="fd-actions">${code?button("journey:0:"+code,"投资建议"):""}${code&&key!=="hl100"?visit(code,"查联接基金"):""}${link(key==="hl100"?"https://www.etf.run/index/CSI/930955":"https://baifenwei.com/index/"+key+"/",key==="hl100"?"等权分位来源":"分位来源")}</div></article>`;
    }).join("")}</div>
    ${valueMap(companies)}
    ${heading("全球市场对照","MSCI · 2026-11-30 固定参考")}
    <p>左侧为同月市盈率，右侧是独立的场内行情参照，跟踪对象可能不同。市场行业构成不同，不能按倍数直接判断谁更便宜。</p>
    ${macro.map(([name,pe,path,id])=>{
      const row=reference(latest,id);
      return `<div class="fd-pair"><span>${link("https://www.msci.com/indexes/index/"+path,name)}　${num(pe)} 倍</span><small>${id} · ${row?h(row.date)+" 日涨跌 "+pct(row.move):"缺当日收盘价"}</small></div>`;
    }).join("")}`;
}
function watchPoint(row,days,asOf){
  const measured=row[days];
  if(measured)return pct(measured.total)+" ("+h(measured.day)+")";
  const start=Date.parse(row.entry+"T00:00:00Z");
  if(!Number.isFinite(start))return "缺少起点净值";
  const due=new Date(start+days*86400000).toISOString().slice(0,10);
  return due>asOf?due+" 到期":"尚无 "+due+" 起的有效结果";
}

function futurePage(data,companies){
  return `${heading("未来三到五年","研究假设 · 2026-12-30")}
    <p>用当前 ETF 重仓企业近五年的财报，检验盈利与现金流。样本按今天可见的持仓选取，存在选择偏差，不能代表整个行业或历史基金表现。</p>
    <div class="dr-grid">${[["110026","算力与自动化"],["013308","云服务与 AI 回报"],["017937","医疗设备更新"],["009051","企业现金分配"]].map(([code,label])=>
      `<article><b>${label}</b><p>${research[code][2]}</p><p>反证 · ${research[code][3]}</p>${basketEvidence(companies,code)}${visit(code,"看对应基金")}</article>`).join("")}
      <article><b>电网与储能</b><p>新增用电能否转成设备订单，再转成经营现金？跟踪电网投资、毛利率和应收账款。若竞争压价，需求扩张也可能无法增厚利润。</p>
      ${link("https://www.iea.org/reports/electricity-2026/grids","IEA 电网研究")}　<button class="dr-jump" data-find-company="600406">国电南瑞 →</button></article>
      <article><b>全球利率与汇率</b><p>若美元利率维持高位，科技股估值可能继续承压。若人民币升值，美元资产折算回报还会下降。</p><a href="#/tab/funds?section=fund-impact">持仓压力测试 →</a></article></div>
    ${heading("美股两条路径","同季公开样本")}
    <p>持有标普500和纳指100，可能重复持有相同的科技公司。先比较共同持仓，再核对基金份额和当天额度。</p>
    <div class="fd-actions">${button("compound:us","对照标普500与纳指100","ctrl-btn")}${visit("161125","标普500")}${visit("161130","纳指100")}</div>
    <a href="#/tab/overview?section=daily-stock&study=track">查看公司入选表现 →</a>
    <hr>${heading("低位观察记录","从首次真实采集起算")}
    <p>两项估值分位都不超过 20% 时记录一次，同一份额 365 天内不重复。起点用之后首个已披露净值日，累计观察 90、365、1095 个自然日后的净值表现。尚未到期或数据有缺口时不估算。</p>
    ${(data?.watch||[]).slice().reverse().map(r=>`<div class="dr-record">${visit(r.code,h(markets[r.key])+" · "+h(r.day))}
      <small>入选 PE / PB 分位 ${pct(r.peRank)} / ${pct(r.pbRank)} · 起点 ${h(r.entry||"等待净值")}</small>
      <p>${[90,365,1095].map(n=>n+" 天　"+watchPoint(r,n,data.day)).join("　")}</p></div>`).join("")||none("尚无符合条件的记录。")}`;
}


function depositPage(){
  return `${heading("下一笔资金怎么分","只在本机试算")}
    <p>这是可修改的长期示例，未评估你的风险承受能力。只用新增资金按缺口比例补足，不卖出现有份额。未核实、暂停和限额外的金额都留着。</p>
    <div class="dr-tools"><label>预算（元） <input type="number" data-budget min="1" max="100000000" step="1" value="${state.budget}"></label><button class="ctrl-btn" type="button" data-default>恢复示例</button></div>
    <div class="dr-targets">${lanes.map(([name],i)=>`<label>${name} %<input type="number" min="0" max="100" step="1" data-target="${i}" value="${state.targets[i]}"></label>`).join("")}</div>
    <div data-deposit aria-live="polite"></div><p>同方向有多只基金时，优先使用唯一标记的重点、补差或新增入口。纯债和其他债基期限不明确时须先核实。试算不会改动已存的三档方案。</p>
    <a href="#/tab/funds?section=fund-plan">去「下一笔」核对计划 →</a>`;
}
function allocation(rows){
  const result=nextDeposit(rows,state.budget*100,state.targets);
  if(!Number.isInteger(state.budget)||!result)return none("请输入整元预算，目标比例须为 0 至 100 的整数并合计 100%。");
  const {lines,held,outside}=result;
  if(outside)return none("另有 "+money(outside)+" 元未纳入示例方向。为避免多算缺口，已暂停分配。请在「下一笔」中按持有方向设定目标。");
  return `<p><b>按今日记录可用 ${money(state.budget*100-held)} 元　留待核对 ${money(held)} 元</b></p>
    ${lines.map(l=>`<div class="fd-pair"><span><b>${l.name}</b> · 持有 ${money(l.amount)} 元
    <small>${l.row?h(l.row.name)+" · "+(!l.row.code||l.row.partial?"核对份额":statusText(l.row)):l.funds.length?"需指定唯一入口":"未选基金"}</small></span>
    <span>计划 ${money(l.share)} 元<small>可用 ${money(l.available)} 元</small></span></div>`).join("")}`;
}

export async function mount(root,book,funds,latest,setSales){
  const [daily,desk]=await Promise.all([loadDailyStock().catch(()=>null),loadDiscovery().catch(()=>null)]);
  if(!root.isConnected)return;
  const match=d=>d?.batch_id&&d.batch_id===latest?.batch_id;
  const data=match(desk)?desk:null,stock=match(daily)?daily:null;
  const companies=universe(stock,data);
  const aligned=stock&&data&&stock.day===data.day&&data.period===stock.library?.period?data:null;
  const positions=new Map(funds.map(f=>[f.code,lookThrough(aligned,f.code)]));
  for(const c of companies){
    c.routes=participation(c,funds,book.rows,aligned,today(),positions);
    Object.assign(c,review(c,aligned));
    c.windows={3:historyWindow(c,aligned,3),5:c.history};
  }
  setSales?.(new Map(funds.map(f=>[f.code,agencyLink(directoryStatus(data,f.code),f.code)])));
  const items=funds.filter(f=>research[f.code]).map(f=>({...assess(f,data,companies,book.rows),directory:directoryStatus(data,f.code)}))
    .sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(b.watch)-Number(a.watch));
  const stale=!data||!stock||!fresh(stock.day,today())||!fresh(data.day,today());
  root.innerHTML=`<section class="fd-card dr">
    <div class="dr-lead"><div><small>价值研究　/　${h(data?.day||stock?.day||"本批无日期")}</small>
      <h2>基金与企业研究</h2></div>
      <div class="cr-entry">${button("compound","基金穿透","ctrl-btn")}
      <button type="button" class="dr-jump" data-catalog>返回场外清单 ↑</button></div></div>

    ${stale?none("部分研究快照缺失、过期或批次不一致。受影响的筛选暂停，请刷新或检查数据中心。"):""}
    ${data?.errors?.length?`<details><summary>本轮 ${data.errors.length} 项数据未通过校验</summary>${h(data.errors.join(" · "))}</details>`:""}
    <div class="dr-tabs">${Object.entries(tabs).map(([k,label])=>`<button type="button" data-section-dr="${k}">${label}</button>`).join("")}</div>
    <div data-work></div></section>`;
  const q=sel=>root.querySelector(sel);
  const pane=q("[data-work]");
  const fill=()=>{
    const node=q("[data-company-list]");
    node.innerHTML=companyList(companies);
    q("[data-filter-count]").textContent=filterCount();
  };
  const draw=()=>{
    root.querySelectorAll("[data-section-dr]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.sectionDr===state.tab)));
    pane.innerHTML=({companies:()=>companyPage(companies,stock),funds:()=>fundPage(items,book),
      map:()=>mapPage(data,latest,companies),future:()=>futurePage(data,companies),deposit:depositPage})[state.tab]();
    if(state.tab==="deposit")q("[data-deposit]").innerHTML=allocation(book.rows);
  };
  root.oninput=e=>{
    const el=e.target;
    if(el.matches("[data-model],[data-scrub]")){modelInput(el,companies);return;}
    if(el.matches("[data-company-search]")){state.q=el.value;state.focus="";state.limit=10;fill();}
    if(el.matches("[data-only-open]")){state.onlyOpen=el.checked;state.limit=10;fill();}
    if(el.matches("[data-ranking]")){state.order=el.value;fill();}
    if(el.matches("[data-target],[data-budget]")){
      if(el.matches("[data-budget]"))state.budget=el.valueAsNumber;
      else state.targets[Number(el.dataset.target)]=el.valueAsNumber;
      q("[data-deposit]").innerHTML=allocation(book.rows);
    }
  };
  root.onchange=e=>{
    if(e.target.matches("[data-choice]")){
      state.focus=e.target.value;fill();q("[data-choice]").focus({preventScroll:true});
    }
  };
  root.addEventListener("toggle",e=>{
    const el=e.target;
    if(!el.open||!el.dataset.stock)return;
    const c=companies.find(c=>c.card.code===el.dataset.stock);
    const box=el.querySelector("[data-financial]");
    if(c&&box&&!box.childElementCount)box.innerHTML=companyDetail(c);
  },true);
  root.onclick=e=>{
    const btn=e.target.closest("button");
    if(!btn||btn.hasAttribute("data-fund"))return;
    const d=btn.dataset;
    if("catalog" in d){root.parentElement.querySelector(".fx-library").scrollIntoView({block:"start"});return;}
    if("filterToggle" in d){
      state.filters=!state.filters;
      q(".dr-options").hidden=!state.filters;
      btn.setAttribute("aria-expanded",String(state.filters));return;
    }
    if(d.cycle){
      state.focus=d.cycle;fill();q("[data-cycle]")?.focus({preventScroll:true});return;
    }
    if(d.evidence){
      const picker=q("[data-choice]");
      if(picker.selectedIndex>=state.limit){state.limit=picker.selectedIndex+1;fill();}
      const detail=q('[data-stock="'+d.evidence+'"]');
      if(detail){detail.open=true;detail.querySelector("summary").focus({preventScroll:true});detail.querySelector("summary").scrollIntoView({block:"start"});}
      return;
    }
    if("more" in d){state.limit+=10;fill();return;}
    if(d.sectionDr){state.tab=d.sectionDr;if(state.fund==="one")state.fund="watch";state.open="";}
    else if(d.visit){state.tab="funds";state.open=d.visit;state.fund="one";}
    else if(d.findCompany){state.tab="companies";state.q=d.findCompany;state.focus=d.findCompany;state.onlyOpen=false;state.limit=10;state.flags.clear();}
    else if(d.lens&&state.tab==="companies"){
      if(state.flags.has(d.lens))state.flags.delete(d.lens);else state.flags.add(d.lens);
      btn.setAttribute("aria-pressed",String(state.flags.has(d.lens)));state.limit=10;fill();return;
    }else if(d.lens){state.fund=d.lens;state.open="";}
    else if("default" in d){state.targets=lanes.map(l=>l[2]);state.budget=100;}
    else return;
    draw();
    if(d.findCompany&&q("[data-stock]")){
      q("[data-stock]").open=true;
      q("[data-lab]").open=true;
    }
    if(d.findCompany||d.visit)q(".dr-tabs").scrollIntoView({block:"start"});
  };
  draw();
}
