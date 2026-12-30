import {allowed,apportion,availability,buckets,groups,indexed,sum,summary,today} from "./fundBook.js";
import {computeXirr} from "./wealthOs.js";

const amountOK=n=>Number.isSafeInteger(n)&&n>0&&n<=1e12;
const keys=Object.keys(buckets);

// Simplified constant-asset comparison. Published NAVs already reflect running expenses.
export function compareFunds(rows,group,amount,months,day=today()) {
  if(!Object.hasOwn(groups,group)||!amountOK(amount)||!Number.isInteger(months)||months<1||months>600)return [];
  return rows.filter(r=>r.group===group).map(row=>{
    const p=row.profile||{}, reasons=[];
    const flag=availability(row,day);
    if(row.partial||!row.code)reasons.push("核对代码与份额");
    if(flag==="unknown")reasons.push("核对今日申购");
    if(flag==="closed")reasons.push("暂停申购");
    if(flag==="capped"&&row.limit<amount)reasons.push("今日额度不足");
    const missing=[p.annual,p.buy,p.sell].some(n=>!Number.isFinite(n));
    if(missing)reasons.push("补齐三项费用");
    if(!missing&&p.term!==months)reasons.push("核对该期限赎回费");
    const base=amount/(1+(p.buy||0)/100);
    const cost=missing||p.term!==months?null:Math.round((amount-base)+base*(p.annual*months/12+p.sell)/100);
    return {row,cost,reasons,eligible:indexed.includes(group)&&!reasons.length};
  }).sort((a,b)=>a.eligible&&b.eligible?a.cost-b.cost:Number(b.eligible)-Number(a.eligible));
}

export function currentTargets(rows) {
  const {byBucket}=summary(rows);
  const points=apportion(10000,keys.map(k=>byBucket[k]||0));
  return Object.fromEntries(keys.map((k,i)=>[k,points[i]]));
}

// Allocate only the new deposit. Never sell or move an unfilled order to another bucket.
export function rebalance(rows,targets,budget,day=today()) {
  const weights=keys.map(k=>targets?.[k]??0);
  if(!amountOK(budget)||weights.some(w=>!Number.isInteger(w)||w<0||w>10000)||
     weights.reduce((s,n)=>s+n,0)!==10000)return null;
  const {total,byBucket}=summary(rows);
  const gaps=keys.map((k,i)=>{
    const gap=BigInt(total+budget)*BigInt(weights[i])-BigInt(byBucket[k]||0)*10000n;
    return gap>0n?gap:0n;
  });
  const shares=apportion(budget,gaps);
  const lines=keys.map((key,i)=>{
    const row=rows.find(r=>r.route&&groups[r.group][1]===key);
    const current=byBucket[key]||0, target=shares[i];
    const available=allowed(row,target,day);
    return {key,row,current,target,available,after:current+available};
  });
  const placed=sum(lines,"available");
  return {lines,total,placed,heldBack:budget-placed,after:total+placed};
}

// Hypothetical simultaneous shocks. A bond term label is not a modified duration.
export function stress(rows,inputs) {
  const {total,byBucket}=summary(rows);
  const {cn=0,hk=0,us=0,fx=0,gold=0,bp=0,duration}=inputs;
  if(![cn,hk,us,fx,gold].every(n=>Number.isFinite(n)&&Math.abs(n)<=100)||
     !Number.isFinite(bp)||Math.abs(bp)>200||
     (byBucket.bond&&bp&&(!Number.isFinite(duration)||duration<=0||duration>50)))return null;
  const moves={cn,hk,us:us+fx+us*fx/100,gold,bond:bp?-duration*bp/100:0,cash:0,other:0};
  const lines=Object.entries(byBucket).map(([key,base])=>({
    key,base,move:moves[key],diff:Math.round(base*moves[key]/100)
  })).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff));
  const diff=sum(lines,"diff");
  return {lines,total,diff,after:total+diff};
}

// Events are date-sorted at the storage boundary. Values are post-flow, end-of-day.
export function progress(events=[]) {
  const start=events[0], points=[];
  if(!start)return {points,pending:0};
  let paid=0,drawn=0,dividends=0,pending=0;
  for(const e of events) {
    if(e.kind==="value") {
      const basis=start.amount+paid-drawn-dividends;
      points.push({...e,paid,drawn,dividends,basis,profit:e.amount-basis});
      pending=0;
    } else {
      if(e.kind==="in")paid+=e.amount;
      if(e.kind==="out")drawn+=e.amount;
      if(e.kind==="dividend")dividends+=e.amount;
      pending++;
    }
  }
  const end=points.at(-1);
  const days=(Date.parse(end.date)-Date.parse(start.date))/86400000;
  const result={points,end,days,pending,rate:null,reason:"还需下一次市值"};
  if(!days)return result;
  if(days<365)return {...result,reason:"记录满 365 天再显示"};
  const net=new Map([[start.date,-start.amount]]);
  for(const e of events) {
    if(e.date>end.date)break;
    if(e.kind!=="value")net.set(e.date,(net.get(e.date)||0)+(e.kind==="in"?-e.amount:e.amount));
  }
  net.set(end.date,(net.get(end.date)||0)+end.amount);
  const flows=Array.from(net,([date,amount])=>({date,amount})).filter(f=>f.amount);
  // Only quote an annual rate for a full year of conventional cash flows with a verified root.
  let positive=false;
  for(const f of flows) {
    if(f.amount<0&&positive)return {...result,reason:"资金多次转向，年化可能不唯一"};
    if(f.amount>0)positive=true;
  }
  if(!flows.length||flows[0].amount>=0||!positive)return {...result,reason:"缺少有效的投入或回收"};
  const first=Date.parse(flows[0].date);
  if(Date.parse(flows.at(-1).date)-first<365*86400000)return {...result,reason:"有效现金流未满一年"};
  const rate=computeXirr(flows);
  if(Number.isFinite(rate)&&rate> -100) {
    const residual=flows.reduce((n,f)=>n+f.amount/(1+rate/100)**((Date.parse(f.date)-first)/31536000000),0);
    if(Math.abs(residual)<=Math.max(.01,Math.abs(end.basis)*1e-8))return {...result,rate,reason:""};
  }
  return {...result,reason:"现金流不足以可靠年化"};
}
