import { escHtml as h, fmtSigned, fmtNum, valClass, getShortName } from "./format.js";
import { changesHTML, disclosureRows } from "./dailyChanges.js";

export const spans = [["1","1日"],["5","5日"],["20","20日"],["60","60日"],["ytd","年初至今"],["year","近1年"]];
export const flowSpans = [["1","1日"],["5","5日"],["10","10日"],["20","20日"],["60","60日"]];
const sym = x => "#/symbol/" + encodeURIComponent(x.id);
export const label = x => getShortName(x.id,x.name);
const shortDay = d => d ? d.slice(5).replace("-", "/") : "—";
const pc = x => fmtSigned(x,2,"%");
const money = n => fmtSigned(n,2);
const number = Number.isFinite;
const swatch = (n,k) => `<span class="${valClass(n)}">${k}</span>`;
export function choices(items, selection, attr) {
  return `<div class="v5-choices">${items.map(([key,name]) =>
    `<button type="button" data-${attr}="${h(key)}" aria-pressed="${key===selection}">${h(name)}</button>`).join("")}</div>`;
}
export function performance(x, period, dashboard) {
  const periodData = dashboard.returns[x.id]?.[period];
  return { ...x, pct: periodData?.pct ?? null, start: periodData?.start };
}
export function distribution(items) {
  const rows = items.filter(x=>number(x.pct)).sort((a,b)=>b.pct-a.pct);
  const up=rows.filter(x=>x.pct>0).length, down=rows.filter(x=>x.pct<0).length;
  return {up,down,flat:rows.length-up-down,total:rows.length,high:rows[0],low:rows.at(-1)};
}

export function briefing(latest) {
  const d=latest.dashboard;
  const assets=latest.global_markets.map(x=>performance(x,"1",d));
  const stats=distribution(assets);
  const funds=latest.cn_etfs.filter(x=>x.flow_as_of===d.anchor && number(x.net_flow_yi)).sort((a,b)=>b.net_flow_yi-a.net_flow_yi);
  const positive=funds.find(x=>x.net_flow_yi>0), negative=funds.slice().reverse().find(x=>x.net_flow_yi<0);
  const leaders = [positive,negative].filter(Boolean).map(x=>`${x.net_flow_yi>0?"净流入最多":"净流出最多"}：${label(x)} ${fmtNum(Math.abs(x.net_flow_yi),2)} 亿`);
  const change = x=>x ? `${label(x)} ${pc(x.pct)}`:"—";
  const basis=latest.bonds?.spread_basis;
  return {
    stats,
    headline:stats.total ? `${stats.total} 个标的中，${stats.up} 个上涨，${stats.down} 个下跌${stats.flat ? `，${stats.flat} 个持平` : ""}` : "今日收盘数据暂缺",
    lines:[
      ["全球收盘",stats.total ? `涨跌幅最高为${change(stats.high)}，最低为${change(stats.low)}。` : "暂无可比较数据。","#/tab/global"],
      ["资金流向", `${shortDay(d.anchor)} 覆盖 ${funds.length}/${latest.cn_etfs.length} 只。${leaders.length ? leaders.join("，") + "。" : "缺少有效的非零申赎。"}`,"#/tab/etf?flow=1"],
      ["同日利差",basis ? `${shortDay(basis.date)} 美债与中债 10 年期利差 ${fmtSigned(basis.bp,0)} bp。` : "近期缺少共同利率日期。","#/tab/bonds"]
    ]
  };
}

// Same holding periods, each based on the instrument's own exchange close.
export function benchmarkGrid(latest) {
  const benchmarks = [["000001","上证指数"],["HSI","恒生指数"],["SPY","标普 ETF"],["GLD","黄金 ETF"]];
  const periods = ["1","5","20"];
  const rows = benchmarks.map(([id, name]) => {
    const x = latest.global_markets.find(item => item.id === id);
    if (!x) return "";
    return `<tr><th scope="row"><a href="${sym(x)}" title="${h(label(x))} · ${h(id)}">${name}</a>
      <time>${h(shortDay(x.as_of))}</time></th>${periods.map(p => {
      const {pct,start} = performance(x,p,latest.dashboard);
      return `<td title="${h(start || "—")} 至 ${h(x.as_of || "—")}" class="${valClass(pct)}">${number(pct) ? pc(pct) : "—"}</td>`;
    }).join("")}</tr>`;
  }).join("");
  if (!rows) return "";
  return `<div class="benchmarks"><div class="v5-super">区间表现<span>按收盘价</span></div><table aria-label="跨市场区间涨跌幅"><thead><tr><th scope="col">基准 · 收盘</th>
    ${periods.map(p => `<th scope="col">${p} 日</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function marketPulse(latest) {
  const {up,flat,down,total}=distribution(latest.global_markets.map(x=>performance(x,"1",latest.dashboard)));
  const {target:day,flows,total:funds}=disclosureRows(latest);
  const badge=day && funds ? (flows===funds ? "已齐" : flows ? flows+"/"+funds+" 已更新" : "待更新") : "待核实";
  return `<a href="#/tab/overview?section=v5-brief" title="按各标的最近收盘统计，查看市场简报">
    <span>市场涨跌</span>${total?`<b class="val-up">涨 ${up}</b><b>平 ${flat}</b><b class="val-down">跌 ${down}</b>`:"待核实"}</a>
    <a href="#/tab/etf" title="查看 ETF 份额与净申赎明细"><span>ETF 资金</span><b>${day?h(shortDay(day))+" ":""}${badge}</b></a>`;
}

export function briefHTML(latest, records = []) {
  const {headline,lines,stats:s}=briefing(latest);
  const dates = [...new Set(latest.global_markets.map(e=>e.as_of).filter(Boolean))].sort();
  const range = dates.length > 1 ? dates[0] + " 至 " + dates.at(-1) : dates[0] || "待核验";
  return `<div class="v5-lead" role="group" aria-label="每日市场摘要">
    <div class="v5-super">市场宽度 <span title="收盘日 ${h(range)}">${h(dates.map(shortDay).filter((_,i,a)=>!i||i===a.length-1).join(" – "))}</span></div>
    <div class="breadth-row"><div class="width-ring" style="--u:${s.total ? 100*s.up/s.total:0}%;--f:${s.total ? 100*(s.up+s.flat)/s.total:100}%" aria-hidden="true"><span>${s.total}<small>个标的</small></span></div><h1 aria-label="${h(headline)}">${s.total ? `<span>上涨 <b class="val-up">${s.up}</b></span>
      <span>持平 <b>${s.flat}</b></span><span>下跌 <b class="val-down">${s.down}</b></span>` : h(headline)}</h1></div>
    <div class="v5-sub"><span>按各自最近收盘</span><a href="#/tab/method">核验数据 ↗</a></div>
  </div>${benchmarkGrid(latest)}${changesHTML(latest,records,lines)}`;
}

export function heatRows(latest,scope,period,ids) {
  const pool=new Map([...latest.global_markets,...latest.cn_etfs].map(x=>[x.id,x]));
  const rows=scope==="funds" ? latest.cn_etfs : scope==="watch" ? ids.map(id=>pool.get(id)).filter(Boolean) : latest.global_markets;
  const groups=new Map();
  for(const x of rows) {
    let key=scope==="funds" ? Object.keys(latest.dashboard.groups).find(k=>latest.dashboard.groups[k].includes(x.id))
      : scope==="watch" ? "自选" : ["美债","商品","债券"].includes(x.region) ? "商品与债券" : x.region;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(performance(x,period,latest.dashboard));
  }
  const order = ["A股","行业","港股","美股","跨境","商品与债券","外汇"];
  return [...groups].sort(([a],[b])=> (order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99));
}

export function heatHTML(latest,scope,period,ids) {
  const groups=heatRows(latest,scope,period,ids);
  const rows=groups.flatMap(([,items])=>items);
  const stats=distribution(rows);
  const limit=({1:3,5:6,20:12,60:20,ytd:35,year:35})[period];
  const cell=x=>{
    const tone=!number(x.pct)||x.pct===0?"neutral":x.pct>0?"positive":"negative";
    const strength=number(x.pct) ? Math.min(100,Math.round(100*Math.abs(x.pct)/limit)):0;
    const detail=`${label(x)}（${x.id}） ${x.start||"—"} 至 ${x.as_of} · ${pc(x.pct)}`;
    return `<div class="v5-cell ${tone}" style="--strength:${9+Math.round(strength*.43)}%">
      <a href="${sym(x)}" title="${h(detail)}" aria-label="${h(detail)}"><span>${h(label(x))}</span>
      <strong>${pc(x.pct)}</strong><small>${h(x.id)}　${h(shortDay(x.as_of))}</small></a>
      <button type="button" class="v5-star" data-fav="${h(x.id)}" aria-pressed="${ids.includes(x.id)}" aria-label="${ids.includes(x.id)?"移出":"加入"}自选 ${h(label(x))}">${ids.includes(x.id)?"★":"☆"}</button>
    </div>`;
  };
  return `<div class="v5-title"><h2>全球资产热力图</h2>${choices(spans,period,"span")}</div>
    <div class="v5-toolbar">${choices([["world","全球"],["funds","境内 ETF"],["watch","自选"]],scope,"scope")}
      <span class="v5-sub">${swatch(1,`上涨 ${stats.up}`)}　持平 ${stats.flat}　${swatch(-1,`下跌 ${stats.down}`)}${rows.length>stats.total ? `　缺失 ${rows.length-stats.total}`:""}</span></div>
    <div class="v5-map">${groups.map(([name,items])=>`<div class="v5-map-row"><div class="v5-zone">${h(name)}</div>
      <div class="v5-cells" style="--cols:${Math.ceil(items.length / Math.ceil(items.length / 5))}">${items.map(cell).join("")}</div></div>`).join("") || '<button type="button" class="v5-empty" data-edit>当前分组为空，添加自选 ›</button>'}</div>
    <div class="v5-foot"><span>本币收盘涨跌 · 日期为各自收盘日 · “—” 表示历史不足</span>
      <span class="v5-legend">−${limit}% <i></i> +${limit}%</span></div>`;
}

export function summarizeFlows(latest,span) {
  const d=latest.dashboard;
  const map=new Map(latest.cn_etfs.map(e=>[e.id,e]));
  const sum=(members,key)=>members.every(m=>number(m[key])) && members.length
      ? +members.reduce((total,m)=>total+m[key],0).toFixed(2) : null;
  const entries=Object.entries(d.groups).map(([name,ids])=>{
    const members=ids.map(id=>{
      const [cur,prev]=d.flows[id][span];
      return {...map.get(id),cur,prev,delta:number(cur)&&number(prev)?+(cur-prev).toFixed(2):null};
    });
    const cur=sum(members,"cur"),prev=sum(members,"prev");
    return {name,members,cur,prev,delta:number(cur)&&number(prev)?+(cur-prev).toFixed(2):null,count:members.filter(x=>number(x.cur)).length};
  });
  return entries.sort((a,b)=>Number(number(b.cur))-Number(number(a.cur))||b.cur-a.cur);
}

export function flowPreview(latest) {
  const groups=summarizeFlows(latest,"5");
  return `<div class="v5-title"><h2>资金轮动 <small>近 5 个交易日 · 截至 ${h(latest.dashboard.anchor)} · 亿元</small></h2>
    <a href="#/tab/etf?flow=5">查看 ETF 资金流 →</a></div>
    <div class="v5-flow-grid">${groups.map(g=>`<a href="#/tab/etf?flow=5&sector=${encodeURIComponent(g.name)}">
      <span>${g.name}<small>${g.count}/${g.members.length}</small></span>
      <strong class="${valClass(g.cur)}">${number(g.cur)?money(g.cur):"暂缺"}</strong>
      <small>${number(g.delta)?`较前期 ${money(g.delta)}`:"连续数据不足"}</small></a>`).join("")}</div>`;
}

export function rotationHTML(latest,span,sector,rank) {
  const groups=summarizeFlows(latest,span);
  const limit=Math.max(1,...groups.flatMap(g=>[Math.abs(g.cur||0),Math.abs(g.prev||0)]));
  const data=latest.dashboard;
  const dates=data.periods[span];
  const bar=(v,prev)=> number(v) ? `<i class="${v>0?"positive":"negative"} ${prev?"prior":""}" style="width:${Math.abs(v)/limit*50}%;${v>=0?"left":"right"}:50%"></i>`:"";
  const list=groups.filter(g=>!sector||g.name===sector).flatMap(g=>g.members);
  const ranked=list.filter(x=>number(x.cur)&&(rank!=="delta"||number(x.delta))).sort((a,b)=>rank==="delta"?b.delta-a.delta:rank==="out"?a.cur-b.cur:b.cur-a.cur);
  const interval=(start,end)=>span==="1" ? end||"—" : `${start||"—"} 至 ${end||"—"}`;
  const omitted=list.filter(x=>!ranked.includes(x));
  const cmp=g=>!number(g.delta)?"缺可比值":g.prev<0&&g.cur>0?"转为净流入":g.prev>0&&g.cur<0?"转为净流出":g.delta>0?"净额增加":g.delta<0?"净额减少":"净额持平";
  return `<div class="v5-title"><h2 aria-label="资金流向与板块轮动">板块轮动 <small>亿元</small></h2>${choices(flowSpans,span,"flow")}</div>
    <div class="v5-sub flow-period"><span>本期 ${h(interval(dates.start,data.anchor))}</span><span>前期 ${h(interval(dates.prior_start,dates.prior_end))}</span></div>
    <div class="v5-rot-grid"><div>
      <div class="v5-rot-head"><strong>资产分类</strong><span class="v5-sub">实色为本期，浅色为前期</span></div>
      <div class="v5-rot-row v5-label"><span>分类 / 覆盖</span><span>流出 ←　0　→ 流入</span><span>本期</span><span>前期</span><span>净额变化</span></div>
      ${groups.map(g=>`<button class="v5-rot-row" data-sector="${g.name}" aria-pressed="${sector===g.name}" type="button">
        <span>${g.name} <small>${g.count}/${g.members.length}</small></span>
        <span class="v5-bars">${bar(g.prev,true)}${bar(g.cur,false)}</span>
        ${swatch(g.cur,money(g.cur))}<span>${money(g.prev)}</span>
        <span>${money(g.delta)}<small>${cmp(g)}</small></span></button>`).join("")}
      <p class="v5-sub">点选分类查看成分。仅当全部成分在对应窗口内连续有效时汇总，不补零。6 类样本仅代表跟踪池。</p>
    </div><div>
      <div class="v5-rot-head"><strong>${h(sector||"全部")} · ${ranked.length}/${list.length}</strong>
      ${choices([["in","净额↓"],["out","净额↑"],["delta","变化↓"]],rank,"rank")}</div>
      <div class="v5-rank-row v5-label"><span>基金名称</span><span>本期净额</span><span>较前期</span></div>
      <div class="v5-rank-list">${ranked.map(x=>`<a class="v5-rank-row" href="${sym(x)}"><span>${h(label(x))}<small>${h(x.id)}</small></span>${swatch(x.cur,money(x.cur))}${swatch(x.delta,money(x.delta))}</a>`).join("")||'<p class="v5-sub">暂无符合窗口要求的成分。</p>'}</div>
      ${omitted.length ? `<details class="v5-omitted"><summary>未参与排序 · ${omitted.length} 只</summary>${omitted.map(x=>`<a href="${sym(x)}">${h(label(x))} · ${number(x.cur)?"前期不足":"本期不足"} ›</a>`).join("")}</details>` : ""}
      <div class="v5-foot"><button type="button" data-sector="">全部分类</button><a href="#/tab/method">核对数据 →</a></div>
    </div></div>`;
}
