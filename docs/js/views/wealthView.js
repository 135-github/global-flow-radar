import { loadWealth } from "../data.js";
import { escHtml as esc } from "../format.js";
import { worldLand } from "./worldLand.js";
import { baseCase, simulate, performance, assetNames, windowFlow, indexSeries, growth } from "../wealthModel.js";

const sections = ["美国财政","AI 投资回报","货币购买力","资金迁移地图","战略资源","资产情景"];
const presets = {
  "基准":{}, "生产率提升":{growth:3.5,rate:4}, "利率上行":{rate:5.5},
  "收支调整":{tax:18,spend:18.5}, "低增长":{growth:0.5,inflation:1.5}
};
const names={MSFT:"微软",GOOGL:"Alphabet",AMZN:"亚马逊",META:"Meta"};
const cik={MSFT:"789019",GOOGL:"1652044",AMZN:"1018724",META:"1326801"};
const geo = {"19992":[13,52],"41408":[107,37],"42609":[139,37],"42005":[114,22],"29998":[-100,57],
  "43001":[127,37],"46019":[104,1],"42102":[78,22],"30309":[-52,-12],"60089":[134,-25],"59994":[18,8]};
const ink=["var(--wm-blue)","var(--wm-gold)","var(--wm-sea)","var(--text-sec)"];
const fmt=(x,d=1)=>Number.isFinite(x)?x.toLocaleString("zh-CN",{minimumFractionDigits:d,maximumFractionDigits:d}):"—";
const sign=(x,d=1)=>(x>0?"+":"")+fmt(x,d);
const percent=x=>Number.isFinite(x)?sign(x)+"%":"—";
const amount=x=>`<span class="${x<0?"wm-minus":"wm-plus"}">${sign(x,2)}</span>`;
const link=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
const fred=(k,title)=>link("https://fred.stlouisfed.org/series/"+k,title);
const caption=s=>`<p class="wm-caption">${s}</p>`;
const card=(title,body,meta="")=>`<article class="wm-card"><div class="wm-heading"><h3>${title}</h3>${meta}</div>${body}</article>`;
const metrics=items=>`<div class="wm-metrics">${items.map(([k,v,u])=>`<div><small>${k}</small><strong>${v}</strong><small>${u}</small></div>`).join("")}</div>`;
const table=(heads,rows)=>`<div class="wm-scroll" tabindex="0"><table><thead><tr>${heads.map(k=>`<th>${k}</th>`).join("")}</tr></thead>
  <tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const select=(key,title,options,value)=>`<select data-control="${key}" aria-label="${title}">${options.map(([k,v])=>`<option value="${esc(String(k))}" ${String(k)===String(value)?"selected":""}>${esc(v)}</option>`).join("")}</select>`;
const choices=(key,items,current)=>`<div class="wm-choices">${items.map(([k,s])=>`<button type="button" data-${key}="${esc(String(k))}" aria-pressed="${k===current}">${esc(s)}</button>`).join("")}</div>`;
const val=(d,key)=>d.sources[key]?.values || [];
const line=(label,rows,color=0)=>({label,rows,color:ink[color]});

function plot(tracks, unit="", ref=null) {
  const lines=tracks.filter(v=>v.rows.length);
  if(!lines.length) return caption("当前没有可绘制的记录。");
  const labels=[...new Set(lines.flatMap(t=>t.rows.map(r=>r[0])))].sort();
  const all=lines.flatMap(t=>t.rows.map(r=>r[1])).filter(Number.isFinite);
  if(ref!=null) all.push(ref);
  const min=Math.min(...all),max=Math.max(...all);
  const pad=Math.max(.1,(max-min)*.08), hi=max+pad,lo=min-pad;
  const x=d=>53+labels.indexOf(d)*526/Math.max(1,labels.length-1);
  const y=v=>15+178*(hi-v)/(hi-lo);
  const legend=lines.map(t=>`<span><i style="background:${t.color}"></i>${esc(t.label)}　<b>${fmt(t.rows.at(-1)[1])}${unit}</b></span>`).join("");
  const axes=[0,1,2,3,4].map(i=>{
    const z=lo+(hi-lo)*i/4;
    const d=labels[Math.round((labels.length-1)*i/4)];
    return `<path d="M53 ${y(z)}H579" stroke="var(--border)"/><text x="46" y="${y(z)+4}" text-anchor="end">${fmt(z,hi-lo>20?0:1)}</text>
       <text x="${x(d)}" y="219" text-anchor="${i===0?"start":i===4?"end":"middle"}">${esc(d)}</text>`;
  }).join("");
  const paths=lines.map(t=>{
    const pts=t.rows.filter(r=>Number.isFinite(r[1]));
    if(!pts.length)return "";
    return `<polyline points="${pts.map(([d,v])=>x(d)+","+y(v)).join(" ")}" fill="none" stroke="${t.color}" stroke-width="2.6" stroke-linejoin="round"/>
      ${pts.map(([d,v])=>`<circle cx="${x(d)}" cy="${y(v)}" r="${d===pts.at(-1)[0]?4:3}" fill="${t.color}" opacity="${d===pts.at(-1)[0]?1:.05}"><title>${esc(t.label+" · "+d+"  "+fmt(v,2)+unit)}</title></circle>`).join("")}`;
  }).join("");
  return `<div class="wm-legend">${legend}</div><svg class="wm-plot" viewBox="0 0 600 232" role="img" aria-label="${esc(lines.map(t=>t.label).join("、"))}">${axes}
    ${ref==null?"":`<path d="M53 ${y(ref)}H579" stroke="var(--text-sec)" stroke-dasharray="5 4"/>`}${paths}</svg>`;
}

function evidence(trial){
  const {question,total,yes,rule,unit,samples,controls=[]}=trial;
  const base=controls.filter(r=>r[1]).length;
  const detail=(label,records)=>`<details><summary>${label}</summary>${table(["观察期","结果为是",esc(unit)],records.slice().reverse().map(([d,b,v])=>[esc(d),b?"是":"否",sign(v,2)]))}</details>`;
  if(!total)return card("历史检验 · "+question,caption("有效样本不足，暂不判断。"));
  return `<article class="wm-card wm-test">
    <small>历史检验　${esc(samples[0][0].slice(0,4))} – ${esc(samples.at(-1)[0].slice(0,4))}</small>
    <h3>${esc(question)}</h3><div class="wm-proof"><strong>${yes} / ${total}</strong><span>次符合　${fmt(yes/total*100)}%</span></div>
    <div class="wm-meter"><i style="width:${yes*100/total}%"></i></div>
    ${controls.length?caption(`其他时期 · ${base} / ${controls.length}（${fmt(base/controls.length*100)}%）<br>两组相差 ${sign(100*(yes/total-base/controls.length))} 个百分点`):""}
    ${caption(esc(rule)+" 这组历史观察不能证明因果或预测未来。")}
    ${detail("核对样本与反例",samples)}${controls.length?detail("核对其他时期",controls):""}
  </article>`;
}

function debtResult(p) {
  const a=simulate(p),b=simulate({...baseCase,years:p.years,debt:p.debt});
  const path=(r)=>r.path.map((v,i)=>[i===0?"起点":"第"+String(i).padStart(2,"0")+"年",v]);
  const series=r=>r.path.map((v,i)=>[String(i).padStart(2,"0")+" 年",v]);
  return metrics([["期末债务率",fmt(a.path.at(-1))+"%","公众持债 / GDP"],["名义增长",fmt(a.nominal,2)+"%","实际增长与物价复合"],
    ["首年稳定缺口",sign(a.gap,2),"占 GDP 百分点"]])+
    plot([line("当前假设",series(a)),line("同起点基准",series(b),1)],"%",p.debt)+
    caption(a.gap>0?`若要首年稳住债务率，需增收或减支约 GDP 的 ${fmt(a.gap,2)}%。`:"按当前假设，首年债务率持平或下降。")+
    `<details><summary>逐年拆分与公式</summary>${table(["年份","债务率","利息 / GDP","基本赤字率"],path(a).slice(1).map(([y,v],i)=>[y,fmt(v,2)+"%",fmt(a.costs[i],2)+"%",fmt(a.primary,2)+"%"]))}
    ${caption("当年债务率 = 上年债务率 × (1 + 平均利率) ÷ (1 + 名义增长率) + 非利息支出率 − 收入率。假设不变，债务最低为零，忽略资产交易等调整。平均利率应用于全部期初债务。")}</details>`;
}

function fiscal(d,s) {
  const fields=[["debt","初始债务 / GDP",0,220,1],["growth","实际增长率",-3,6,.1],["inflation","GDP 平减指数涨幅",-1,9,.1],
    ["rate","有效名义利率",0,10,.1],["tax","收入 / GDP",10,28,.1],["spend","非利息支出 / GDP",10,32,.1]];
  const controls=fields.map(([k,label,min,max,step])=>`<label><span>${label}<output data-read="${k}">${fmt(s.p[k])}%</output></span>
    <input type="range" data-param="${k}" min="${min}" max="${max}" step="${step}" value="${s.p[k]}"></label>`).join("");
  const m=val(d,"MSPD"),debt=val(d,"FYPUGDA188S");
  const history=debt.map(([dt,v])=>[dt.slice(0,4),v]);
  const annual=key=>Object.fromEntries(val(d,key).map(([dt,v])=>[dt.slice(0,4),v]));
  const deficits=annual("FYFSD"),spending=annual("FYONET"),balances=annual("FYFSGDA188S"),income=annual("FYFRGDA188S"),interest=annual("FYOIGDA188S");
  const year=Object.keys(deficits).filter(y=>Number.isFinite(spending[y])).at(-1);
  const facts=year?`<p class="wm-summary">${year} 财年联邦收入 ${fmt((spending[year]+deficits[year])/1e6,2)} 万亿，支出 ${fmt(spending[year]/1e6,2)} 万亿，收支差额 ${sign(deficits[year]/1e6,2)} 万亿美元。</p>`:"";
  return card("美国债务可持续性模拟器",choices("preset",Object.keys(presets).map(k=>[k,k]),s.preset)+
    `<div class="wm-simulator"><div class="wm-sliders">${controls}${caption("预设参数均为情景假设，可拖动调整。")}</div>
    <div id="wm-outcome">${debtResult(s.p)}</div></div>`,choices("years",[5,10,20].map(y=>[y,y+" 年"]),s.p.years))+
    `<div class="wm-duo">${card("公众持有联邦债务占 GDP",facts+plot([line("债务率",history)],"%")+
    `<details><summary>历年收支与利息负担 · 占 GDP 百分比</summary>${table(["财年","债务率","收支余额","收入","利息支出"],history.slice().reverse().map(([y,v])=>[y,fmt(v),fmt(balances[y]),fmt(income[y]),fmt(interest[y])]))}</details>`+
    caption("按财年列示。金额和比率分别按源表更新时间展示，利息支出按 FRED 原口径。"))}
    ${card("可交易美债到期分布",m.buckets?bars(m.buckets.map((n,i)=>[["1 年内","1–3 年","3–5 年","5–10 年","10 年以上"][i],n/1000]),"万亿美元")+
    caption(esc(m.date)+" 的可交易美债中，约 "+fmt(m.buckets[0]/m.total*100)+"% 在一年内到期。此处按证券到期日归类，范围与公众持债率不同。"):caption("到期明细暂缺。"))}</div>`;
}

function bars(rows,unit) {
  const high=Math.max(1,...rows.map(r=>Math.abs(r[1]||0)));
  return `<div class="wm-bars">${rows.map(([k,n])=>`<div><span>${esc(k)}</span><div class="wm-meter"><i style="width:${Math.abs(n||0)/high*100}%;background:${n<0?ink[1]:ink[0]}"></i></div><b>${fmt(n,2)}</b></div>`).join("")}</div>`+caption("单位 · "+unit);
}

function ai(d,s){
  const rows=val(d,s.ticker),last=rows.at(-1);
  const header=choices("ticker",Object.entries(names),s.ticker);
  if(!last)return card("AI 投资回报追踪",header+caption("该公司财报暂不可用。"));
  const history=key=>rows.map(r=>[r.end.slice(0,4),r[key]]);
  const url="https://www.sec.gov/Archives/edgar/data/"+cik[s.ticker]+"/"+last.accession.replaceAll("-","")+"/"+last.accession+"-index.htm";
  const cards=metrics([["资本开支",fmt(last.capex),"占营收 "+fmt(last.capex/last.sales*100)+"%"],["营业利润",fmt(last.profit),"营业利润率 "+fmt(last.profit/last.sales*100)+"%"],
    ["自由现金流",fmt(last.fcf),"经营现金流减资本开支"]]);
  const previous=rows.at(-2);
  const comparison=previous && Number(last.end.slice(0,4))===Number(previous.end.slice(0,4))+1?
    `<p class="wm-summary">与上一财年相比，每 100 美元上年资本开支对应的营业利润增量为 ${sign((last.profit-previous.profit)/previous.capex*100,2)} 美元。公司自由现金流变化 ${sign(last.fcf-previous.fcf,2)} 十亿美元。</p>`:"";
  const prod=val(d,"OPHNFB"),v=prod.at(-1);
  return card("AI 投资回报追踪",header+cards+comparison+plot([line("资本开支",history("capex")),line("营业利润",history("profit"),1),line("自由现金流",history("fcf"),2)],"",0)+
    caption(`财年截至 ${esc(last.end)} · ${link(url,"SEC 年报")}。金额均为十亿美元。公司资本开支含非 AI 业务，不能单独推算 AI 项目回报率。`)+
    `<details><summary>逐年核对现金流和折旧</summary>${table(["财年","收入","经营现金流","资本开支","折旧","自由现金流"],rows.slice().reverse().map(r=>[esc(r.end),fmt(r.sales),fmt(r.cash),fmt(r.capex),fmt(r.dep)+(r.includes_amortization?"*":""),fmt(r.fcf)]))}${caption("星号表示含摊销。亚马逊采用购建生产性资产支出，财年以每家公司报告期末为准。")}</details>`)+
    card("四家公司 · 最近完整财年",table(["公司","期末","开支 / 营收","现金流覆盖开支","自由现金流率"],Object.entries(names).map(([k,name])=>{
      const r=val(d,k).at(-1);return r?[name,esc(r.end),fmt(r.capex/r.sales*100)+"%",fmt(r.cash/r.capex,2)+"×",fmt(r.fcf/r.sales*100)+"%"]:[name,"—","—","—","—"];
    }))+caption(v?`美国非农商业部门劳动生产率 · ${v[0].slice(0,4)} 年第 ${1+Math.floor((Number(v[0].slice(5,7))-1)/3)} 季度同比 ${percent(growth(prod))}。仅作全行业参照。`:"劳动生产率暂缺。"));
}

function purchasing(d,s) {
  const inflation=val(d,"CPIAUCSL"), gold=d.prices.GLD, real=d.real;
  const base=Object.fromEntries(inflation.map(([k,v])=>[k.slice(0,7),v]));
  const joint=gold.filter(([m])=>base[m]>0).slice(-s.span);
  const first=base[joint[0]?.[0]], last=joint.at(-1)?.[0];
  const cash=joint.map(([m])=>[m,100*first/base[m]]);
  const adjusted=indexSeries(joint,s.span).map(([m,v])=>[m,v*first/base[m]]);
  const fund=val(d,"CPIAUCSL").at(-1);
  return card("100 美元的实际购买力",metrics([["美国 CPI 同比",percent(growth(inflation)),fund?.[0]?.slice(0,7)||"—"],
    ["现金购买力",fmt(cash.at(-1)?.[1]),"期初 = 100"],["黄金实际购买力",fmt(adjusted.at(-1)?.[1]),last||"—"]])+
    plot([line("黄金 ETF 扣除通胀",adjusted),line("无息美元现金",cash,1)],"",100)+
    caption("按美国季调 CPI 折算，用相同月份对齐 GLD 月末收盘。仅比较美元购买力，缺报月份剔除，未计税费和汇率变化。"),
    choices("span",[[13,"1 年"],[25,"2 年"],[37,"3 年"]],s.span))+
    card("美国 10 年期实际利率",plot([line("通胀保值债券实际收益率",real.slice(-s.span))],"%",0)+
    caption("月末实际收益率由原有宏观采集提供，和上方按 CPI 折算的历史购买力口径不同。"));
}

function mapGraphic(locations,s){
  const us=[163,90], max=Math.max(1,...locations.map(a=>Math.abs(a.value||0)));
  const project=([lon,lat])=>[(lon+180)*2,(84-lat)*2];
  const routes=locations.filter(a=>Number.isFinite(a.value)).sort((a,b)=>Number(a.key===s.region)-Number(b.key===s.region)).map(a=>{
    const p=project(geo[a.key]),buy=a.value>=0,on=s.region===a.key;
    const toward=(s.side===1)===buy;
    const [from,to]=toward?[p,us]:[us,p];
    const hue=buy?"#65e2cc":"#ffbc7d";
    const mx=(p[0]+us[0])/2,my=Math.min(p[1],us[1])-Math.min(63,Math.abs(p[0]-us[0])*.19);
    const path=`M${from}Q${mx} ${my} ${to}`;
    const radius=4+Math.sqrt(Math.abs(a.value)/max)*6;
    return `<g data-region="${a.key}" style="cursor:pointer"><title>${esc(a.name)}　${sign(a.value,2)} 十亿美元</title>
        ${a.value===0?"":`<path d="${path}" fill="none" stroke="${hue}" stroke-width="${on?3:1.1}" opacity="${on?.95:.35}"/>`}
        <circle cx="${p[0]}" cy="${p[1]}" r="${radius+4}" fill="${hue}" opacity=".16"/>
        <circle cx="${p[0]}" cy="${p[1]}" r="${radius}" fill="${hue}" stroke="${on?"white":"#163551"}" stroke-width="${on?2:1}"/>
        ${on||["19992","29998","30309","60089","59994"].includes(a.key)?`<text x="${p[0]}" y="${p[1]+(on?26:-13)}" text-anchor="middle" class="${on?"wm-focus":""}">${esc(a.name)}</text>`:""}</g>`;
  }).join("");
  return `<div class="wm-map"><svg viewBox="0 -6 720 298" role="img" aria-label="以美国为交易一方的长期证券净买卖，详细数值见地区表">
    <defs><pattern id="wm-grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M0 60V0H60" stroke="#95b9dd" stroke-opacity=".14" fill="none"/></pattern></defs>
    <path fill="url(#wm-grid)" d="M0 0H720V290H0Z"/><path fill="#315371" stroke="#50718d" stroke-width=".6" d="${worldLand}"/>${routes}
    <circle cx="163" cy="90" r="16" fill="#81bfff" opacity=".28"/><circle cx="163" cy="90" r="6" fill="#fff"/>
    <text x="163" y="117" text-anchor="middle">美国</text></svg>
    <div><span>● 净买入</span><span>● 净卖出</span><small>圆点大小表示金额绝对值</small></div></div>`;
}

function mapPanel(d,s){
  const tic=val(d,"TIC");
  if(!tic.rows)return card("全球财富迁移地图",caption("跨境交易报告暂未取得。"));
  const end=s.month || tic.date;
  const all=Object.entries(tic.regions).map(([key,name])=>{
    const v=windowFlow(tic.rows[key],end,s.period);
    return {name,key,value:v[s.side],val:v[s.side+1],stock:v[s.side+2],equity:v[s.side+3],treasury:v[5]};
  });
  const locations=all.filter(x=>x.key!=="99996");
  const selected=locations.find(a=>a.key===s.region);
  const total=all.find(a=>a.key==="99996");
  const dest=s.side===1?"境外买卖美国证券":"美国买卖境外证券";
  const files="https://ticdata.treasury.gov/resource-center/data-chart-center/tic/Documents/slt_table";
  return card("全球财富迁移地图",
    `<div class="wm-toolbar">${choices("side",[[1,"境外 → 美国"],[6,"美国 → 境外"]],s.side)}
    ${choices("period",[[1,"单月"],[3,"3 个月"],[12,"12 个月"]],s.period)}</div>`+
    metrics([["全球净买入",amount(total.value),dest],[esc(selected.name)+" · 净买入",amount(selected.value),"实际证券交易"],
      ["持仓估值变化",amount(selected.val),esc(selected.name)+" · 不计入净买入"]])+
    mapGraphic(locations,s)+
    `<div class="wm-toolbar">${select("region","查看地区",locations.map(a=>[a.key,a.name]),s.region)}
      <span>股票 ${amount(selected.equity)}　${s.side===1?"美国国债 "+amount(selected.treasury):""}</span></div>`+
    caption("单位为十亿美元，正值为所选方向净买入，负值为净卖出。美国财政部 TIC 长期证券交易仅覆盖美国与各地区之间的交易。托管地可能不同于最终持有人所在地，全球总计含未绘制地区。底图 Natural Earth。")+
    `<details><summary>全部样本地区与原始月报</summary>${table(["地区","净买入","估值变化","期末持仓","股票净买入"],all.map(a=>[esc(a.name),amount(a.value),amount(a.val),fmt(a.stock,2),amount(a.equity)]))}
     ${caption(link(files+"1.txt","TIC 表 1")+"　"+link(files+"2.txt","TIC 表 2")+"　缺少完整区间时不合计。")}</details>`,
     select("month","截至月份",tic.rows["99996"].slice().reverse().map(r=>[r[0],r[0]]),end))+
    card(esc(selected.name)+" · 近 12 个月净买入",flowBars(tic.rows[s.region].filter(r=>r[0]<=end).slice(-12).map(r=>[r[0],r[s.side]])));
}

function flowBars(data){
  const max=Math.max(1,...data.map(r=>Math.abs(r[1])));
  return `<div class="wm-months">${data.map(([m,v])=>`<div title="${esc(m)} · ${sign(v,2)}"><i style="height:${Math.abs(v)*42/max}%;${v>0?"bottom":"top"}:50%;background:${v>0?ink[2]:ink[1]}"></i><small>${esc(m.slice(5))}</small></div>`).join("")}</div>`+
    caption(esc(data[0]?.[0]||"")+" 至 "+esc(data.at(-1)?.[0]||"")+" · 十亿美元，每根柱为当月净交易额。");
}

function resources(d,s) {
  const cu=val(d,"PCOPPUSDM"),power=val(d,"IPG2211S"),oil=d.prices.BRENT;
  const pool=[["铜价",cu],["电力产业产出",power],["原油期货",oil],["黄金 ETF",d.prices.GLD],["铜矿股",d.prices.COPX]];
  const aligned=Object.fromEntries(pool.map(([k,rows])=>[k,Object.fromEntries(rows.map(([dt,v])=>[dt.slice(0,7),v]))]));
  const dates=Object.keys(aligned["铜价"]).filter(m=>Object.values(aligned).every(series=>Number.isFinite(series[m]))).slice(-s.span);
  return card("铜、电力与能源",metrics([["全球铜价",fmt(cu.at(-1)?.[1],0),"美元 / 吨"],["美国电力产出同比",percent(growth(power)),power.at(-1)?.[0]?.slice(0,7)||"—"],["布伦特原油",fmt(oil.at(-1)?.[1],2),"美元 / 桶"]])+
    plot(pool.slice(0,3).map(([key],i)=>line(key,indexSeries(dates.map(m=>[m,aligned[key][m]]),s.span),i)),"",100)+
    table(["序列","日期","当期值","近 3 月","同比"],pool.map(([k,r])=>[k,esc(r.at(-1)?.[0]?.slice(0,7)||"—"),fmt(r.at(-1)?.[1],2),percent(growth(r,3)),percent(growth(r))]))+
    caption("图中按相同月份对齐，起点为 100。铜为全球月均价格，电力为美国发输配电产业产出指数，其余为月末价格。铜矿股包含公司经营风险，原油期货受换月影响。"),
    choices("span",[[13,"1 年"],[25,"2 年"],[37,"3 年"]],s.span));
}

function scenarios(d,s) {
  const rows=performance(d.scenarios,s.regime);
  const sample=d.scenarios.filter(x=>x.regime===s.regime);
  const options=["扩张升温","扩张降温","防御升温","防御降温"];
  return card("资产情景推演",choices("regime",options.map(k=>[k,k]),s.regime)+
    caption("信用偏好用 HYG / IEF 价格比衡量，通胀预期用 10 年盈亏平衡通胀率衡量。过去 3 个月前者上升归为扩张，否则归为防御。后者上升归为升温，否则归为降温。")+
    `<p class="wm-summary">${s.regime} · ${sample.length} 个信号月　观察次月价格表现</p>`+
    table(["资产","样本","平均","中位数","上涨占比","最差"],rows.map(r=>[assetNames[r.key],r.n,percent(r.average),percent(r.median),r.n?fmt(r.positive,0)+"%":"—",percent(r.low)]))+
    `<details><summary>查看信号和次月价格涨跌</summary>${table(["信号月","信用变化","通胀变化",...Object.keys(assetNames)],sample.slice().reverse().map(r=>[esc(r.month),percent(r.credit),sign(r.inflation,2)+"pp",...Object.keys(assetNames).map(k=>percent(r.outcomes[k]))]))}</details>`+
    caption("按完整自然月匹配，缺失值不参加统计。仅比较收盘价，不含票息、分红与成本。阶段标签是市场信号，不能等同于官方经济周期。小样本不宜外推。"),
    `<small>全部有效月份 ${d.scenarios.length}</small>`);
}

function sources(d){
  const titles={FYPUGDA188S:"公众持债率",FYFSGDA188S:"收支余额率",FYFRGDA188S:"财政收入率",FYOIGDA188S:"联邦利息支出率",FYFSD:"收支差额",FYONET:"联邦净支出",CPIAUCSL:"消费物价",IPG2211S:"电力产出",PCOPPUSDM:"全球铜价",OPHNFB:"劳动生产率"};
  return `<details class="wm-card wm-sources"><summary>查看数据来源和更新日期 · ${esc(d.batch_id)}</summary>`+
    table(["数据","观察期","最近获取","状态"],Object.entries(d.sources).map(([k,r])=>{
      const title=names[k]?link("https://data.sec.gov/api/xbrl/companyfacts/CIK"+cik[k].padStart(10,"0")+".json",names[k]):
        k==="TIC"?link("https://home.treasury.gov/data/treasury-international-capital-tic-system","跨境证券"):
        k==="MSPD"?link("https://fiscaldata.treasury.gov/datasets/monthly-statement-public-debt/","美债到期"):fred(k,titles[k]||k);
      return [title,esc(k.startsWith("FY")?r.date?.slice(0,4)||"—":r.date||"—"),esc(r.retrieved||"—"),({ok:"已取得",cached:"沿用缓存",missing:"暂缺"})[r.state]];
    }))+caption("财政比率以财年标记，生产率为季度数据。月度价格来自全球行情，实际利率和信用偏好来自资金环境。历史序列可能修订，检验按本批数据重算，不代表可交易收益。")+"</details>";
}

const panels=[fiscal,ai,purchasing,mapPanel,resources,scenarios];
export function initWealthView({getLatest}) {
  const host=document.getElementById("wealth-center");
  const s={tab:3,ticker:"MSFT",p:{...baseCase},preset:"基准",span:37,region:"41408",side:1,period:1,month:null,regime:"防御降温"};
  let doc,seq=0;
  function draw(){
    const stale=Object.values(doc.sources).filter(x=>x.state!=="ok").length;
    host.innerHTML=`<div class="wm-title"><div><small>GLOBAL FLOW RADAR　 /　 RESEARCH</small><h2>全球宏观与财富迁移研究中心</h2></div>
    <a href="#/tab/macro?section=hypothesis-center">查看假设追踪 →</a>
    <span>${esc(doc.generated_at.slice(0,16).replace("T"," "))} 北京时间${stale?" · "+stale+" 项来源需核对":""}</span></div>
    ${choices("tab",sections.map((v,i)=>[i,v]),s.tab)}
    <div class="wm-grid"><div class="wm-primary">${panels[s.tab](doc,s)}</div>
      <aside>${evidence(doc.trials[s.tab])}
      <div class="wm-card wm-index"><h3>六项历史检验</h3>${sections.map((label,i)=>`<button type="button" data-tab="${i}" aria-pressed="${s.tab===i}"><span>${label}</span><b>${doc.trials[i].yes} / ${doc.trials[i].total}</b></button>`).join("")}${caption("符合次数 / 有效样本 · 点选查看条件")}</div>
      </aside></div>${sources(doc)}`;
    host.dataset.batch=doc.batch_id;
  }
  host.addEventListener("click",e=>{
    const el=e.target.closest("[data-region],button");
    if(!el||!doc)return;
    const a=el.dataset;
    if(a.tab!=null)s.tab=Number(a.tab);
    else if(a.preset){s.preset=a.preset;s.p={...baseCase,...presets[s.preset],years:s.p.years};}
    else if(a.ticker)s.ticker=a.ticker;
    else if(a.regime)s.regime=a.regime;
    else if(a.region)s.region=a.region;
    else {
      const field=["years","span","side","period"].find(k=>a[k]);
      if(!field)return;
      if(field==="years")s.p.years=Number(a[field]);
      else s[field]=Number(a[field]);
    }
    const fromIndex=!!el.closest(".wm-index");
    const focus=Object.entries(a)[0];
    draw();
    if(fromIndex)host.scrollIntoView({block:"start"});
    if(focus && el.tagName==="BUTTON")host.querySelector(`button[data-${focus[0]}="${focus[1]}"]`)?.focus({preventScroll:true});
  });
  host.addEventListener("change",e=>{
    const k=e.target.dataset.control;
    if(!k)return;
    s[k]=e.target.value;
    draw();
    host.querySelector(`[data-control="${k}"]`)?.focus({preventScroll:true});
  });
  host.addEventListener("input",e=>{
    const k=e.target.dataset.param;
    if(!k)return;
    s.p[k]=Number(e.target.value);
    s.preset="";
    host.querySelectorAll("[data-preset]").forEach(b=>b.setAttribute("aria-pressed","false"));
    host.querySelector(`[data-read="${k}"]`).textContent=fmt(s.p[k])+"%";
    host.querySelector("#wm-outcome").innerHTML=debtResult(s.p);
  });
  async function activate(){
    if(doc && doc.batch_id===getLatest()?.batch_id)return;
    const id=++seq;
    host.innerHTML='<p class="chapter-wait" role="status">正在核对研究数据…</p>';
    try{
      const result=await loadWealth();
      if(id!==seq)return;
      if(!result||result.batch_id!==getLatest()?.batch_id)throw Error("Batch mismatch");
      doc=result;s.month=null;draw();
    } catch {
      if(id!==seq)return;
      doc=null;
      host.innerHTML='<p class="wm-card" role="status">同批次研究数据暂不可用。<button class="ctrl-btn">重新加载</button></p>';
      host.querySelector("button").onclick=activate;
    }
  }
  return {activate,reset(){seq++;doc=null;delete host.dataset.batch;}};
}
