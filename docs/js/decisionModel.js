import {usedClose} from "./quality.js";
import {shiftMonth} from "./hypothesisModel.js";

export const presets={
  balanced:{SPY:30,"510300":20,"2800":10,GLD:15,IEF:25},
  growth:{QQQ:35,SPY:20,"510300":20,"2800":15,GLD:10},
  defensive:{SPY:15,"510300":10,GLD:20,SHY:35,IEF:20}
};
export const stressCases={
  risk:{SPY:-20,QQQ:-27,"510300":-16,"2800":-22,GLD:7,BRENT:-25,COPX:-28,TLT:9,IEF:5,SHY:1},
  rates:{SPY:-8,QQQ:-13,"510300":-6,"2800":-7,GLD:-10,BRENT:4,COPX:-9,TLT:-17,IEF:-8,SHY:-2},
  inflation:{SPY:-12,QQQ:-15,"510300":-8,"2800":-9,GLD:10,BRENT:30,COPX:15,TLT:-13,IEF:-6,SHY:-1}
};
export function scenarioShock(code,key) {
  const shocks=stressCases[key];
  if (!shocks) return null;
  const proxy=({"513100":"QQQ","513500":"SPY","513130":"2800","518880":"GLD","511010":"SHY","511090":"IEF"})[code];
  return shocks[code]??shocks[proxy||"510300"];
}

// One calculation path for both the comparison cards and the editable scenario.
export function shocksFor(weights,key) {
  return Object.fromEntries(Object.keys(weights).map(k=>[k,scenarioShock(k,key)]));
}

export function scenarioResults(weights,amount,budget) {
  return Object.entries(stressCases).map(([key])=>({
    key,...evaluate(weights,shocksFor(weights,key),amount,budget)
  }));
}

export function estimateDates(latest) {
  const day=latest?.meta?.market_dates?.CN;
  const groups=new Map();
  for (const f of latest?.cn_etfs||[]) {
    if (!day || f.flow_as_of!==day || !Number.isFinite(f.net_flow_yi)) continue;
    const date=f.flow_audit?.valuation_date;
    const close=usedClose(f);
    if (!close && date===day) continue;
    const label=close ? "采用收盘价估算" : date ? "采用 "+date+" 净值" : "净值日期待核对";
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(f.id);
  }
  return Array.from(groups,([label,ids])=>ids.join("、")+" "+label).join("。");
}

export function availableLoss(result, amount, budget) {
  if (result.error) return null;
  const limit=amount*budget/100;
  const loss=Math.max(0,-result.money);
  return {loss,limit,remaining:limit-loss,used:loss/limit*100};
}

export function total(weights){
  return Object.values(weights).reduce((a,b)=>a+b,0);
}
export function evaluate(weights,shocks,amount,budget) {
  const sum=total(weights);
  if(!Object.values(weights).every(v=>Number.isFinite(v)&&v>=0&&v<=100)||!(sum>0)||sum>100.000001)
    return {error:"请把持仓合计设为大于 0 且不超过 100%。"};
  if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(budget)||budget<=0||budget>100)
    return {error:"请输入正数本金和 0 到 100 之间的损失上限。"};
  const rows=[];
  for(const [code,weight] of Object.entries(weights)){
    if(weight===0)continue;
    const shock=shocks[code];
    if(!Number.isFinite(shock)||shock< -100)return {error:code+" 缺少有效涨跌幅，暂停计算。"};
    const impact=weight*shock/100;
    if(!Number.isFinite(impact*amount))return {error:"金额或涨跌幅过大，请核对输入。"};
    rows.push({code,weight,shock,impact,money:amount*impact/100});
  }
  const change=rows.reduce((v,r)=>v+r.impact,0);
  return {change,money:amount*change/100,cash:Math.max(0,100-sum),rows:rows.sort((a,b)=>a.impact-b.impact),
          breached:change<=-budget+1e-9};
}

export function returns(prices, start, end){
  return Object.fromEntries(Object.entries(prices).map(([k,p])=>[k,
    p[start]>0 && p[end]>0 ? (p[end]/p[start]-1)*100 : null]));
}

export function samples(doc,horizon,weights,amount,budget) {
  return doc.matches[horizon].map(r=>{
    const shocks=returns(doc.prices,r.month,r.end);
    return {...r,shocks,result:evaluate(weights,shocks,amount,budget)};
  });
}

export function summarize(rows){
  const v=rows.map(r=>r.result.change).filter(Number.isFinite).sort((a,b)=>a-b);
  const n=v.length;
  return {n,weakest:v[0],positive:v.filter(x=>x>0).length,
    median:n?(v[Math.floor((n-1)/2)]+v[Math.floor(n/2)])/2:null};
}

export function mapPositions(rows,prices){
  const values={}, unsupported=[];
  for(const r of rows){
    if(!r.shares)continue;
    if(!Object.hasOwn(prices,r.symbolId)||!Number.isFinite(r.mvCny)||r.mvCny<=0){
      unsupported.push(r.displayName || r.symbolId || "未识别持仓");continue;
    }
    values[r.symbolId]=(values[r.symbolId]||0)+r.mvCny;
  }
  const amount=total(values);
  if(unsupported.length)return {error:"有未覆盖或缺少市值的持仓，保留当前组合。请手动设置权重。涉及 "+unsupported.join("、")};
  if(!amount)return {error:"尚未找到有效持仓。可先用示例或手动填写比例。"};
  const weights=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Math.round(10000*v/amount)/100]));
  const main=Object.keys(weights).sort((a,b)=>weights[b]-weights[a])[0];
  weights[main]=Math.round((weights[main]+100-total(weights))*100)/100;
  return {amount:Math.round(amount*100)/100,weights};
}

// The first V22 release stored one object. Keep that rule when adding new ones.
export function savedLimits(raw,names) {
  const unique=new Map();
  for (const r of Array.isArray(raw)?raw:[raw]) {
    if (!r || typeof r.asset!=="string" || !Object.hasOwn(names,r.asset) ||
        ![1,3,6].includes(r.months) || !Number.isFinite(r.limit) || r.limit<=0 || r.limit>100) continue;
    const {asset,months,limit}=r;
    const key=asset+":"+months;
    if (!unique.has(key)) unique.set(key,{asset,months,limit});
  }
  return [...unique.values()];
}

export function priceAlert(doc,rule) {
  const {asset,months,limit}=rule;
  if(!doc.ready || !doc.anchor || !Object.hasOwn(doc.prices,asset) || ![1,3,6].includes(months) ||
     !Number.isFinite(limit) || limit<=0 || limit>100)return {state:"missing"};
  const start=shiftMonth(doc.anchor,-months);
  const change=returns(doc.prices,start,doc.anchor)[asset];
  if(!Number.isFinite(change))return {state:"missing",start};
  return {start,change,state:change<=-limit+1e-9?"failed":change<=-limit*.8+1e-9?"watch":"clear"};
}

export function benchmark(doc,horizon,weights,amount,budget) {
  if(!doc.anchor)return {n:0};
  const rows=Object.keys(doc.features).filter(m=>shiftMonth(m,horizon)<=doc.anchor)
    .map(m=>({result:evaluate(weights,returns(doc.prices,m,shiftMonth(m,horizon)),amount,budget)}));
  return summarize(rows);
}
