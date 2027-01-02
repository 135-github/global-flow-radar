import {gapShares} from "./fundMath.js";
import {allowed,apportion,availability,buckets,datedEvents,groups,indexed,sum,summary,today} from "./fundBook.js";
import {costInCents,illustration,publicTerms} from "./fundTerms.js";
import {computeXirr} from "./wealthOs.js";
import tradingDates from "./tradingDates.js";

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
    if(row.minimum>amount)reasons.push("未达起购额");
    if(flag==="capped"&&row.limit<amount)reasons.push("今日额度不足");
    const missing=[p.annual,p.buy,p.sell].some(n=>!Number.isFinite(n));
    if(missing)reasons.push("未填"+["年费","折后申购费","赎回费"].filter((_,i)=>!Number.isFinite([p.annual,p.buy,p.sell][i])).join("、"));
    if(!missing&&p.term!==months)reasons.push("核对该期限赎回费");
    const cost=missing||p.term!==months?null:costInCents(amount,months,p.annual,p.buy,p.sell,publicTerms(row));
    return {row,cost,reference:illustration(row,amount,months),reasons,eligible:indexed.includes(group)&&!reasons.length};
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
  const shares=gapShares(total,budget,weights,keys.map(k=>byBucket[k]||0));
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

// Apply the same close-of-day rule to stored records and imported previews.
export function progress(history=[]) {
  const events=datedEvents(history);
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

export function depositGroups(rows,saved=[]){
  const choices=new Map(saved.map(p=>[p.group,p]));
  const grouped=new Map();
  for(const row of rows){
    if(!grouped.has(row.group))grouped.set(row.group,[]);
    grouped.get(row.group).push(row);
  }
  for(const p of saved)if(!grouped.has(p.group))grouped.set(p.group,[]);
  const items=[...grouped].map(([group,funds])=>{
    const preferred=choices.get(group);
    const selected=preferred?funds.find(r=>r.code===preferred.code):
      funds.find(r=>r.guidePick)||funds.find(r=>r.route);
    return {group,funds,current:sum(funds,"amount"),code:selected&&!selected.partial?selected.code:"",
      weight:preferred?.weight||0,paid:0};
  }).sort((a,b)=>b.current-a.current);
  const basis=apportion(10000,items.map(g=>g.current));
  return items.map((g,i)=>({...g,basis:basis[i],weight:saved.length?g.weight:basis[i]}));
}

export function depositPlan(items,gross,reserve,day=today()){
  if(!amountOK(gross)||!Number.isSafeInteger(reserve)||reserve<0||reserve>gross)
    return {error:"请检查本次资金与预留金额，预留不能超过总额。"};
  const budget=gross-reserve;
  const paid=sum(items,"paid");
  if(!items.every(g=>Number.isSafeInteger(g.paid)&&g.paid>=0)||!Number.isSafeInteger(paid)||paid>budget)
    return {error:"已付金额超过可用预算，或金额格式有误。请核对在途款。"};
  const left=budget-paid;
  if(!items.every(g=>Number.isInteger(g.weight)&&g.weight>=0&&g.weight<=10000))
    return {error:"请为每个方向填写 0 至 100 的目标百分比，最多两位小数。"};
  const weight=sum(items,"weight");
  if(weight!==10000&&left>0)return {error:"目标合计 "+(weight/100).toFixed(2)+"%，"+
    (weight<10000?"还差 ":"超出 ")+(Math.abs(10000-weight)/100).toFixed(2)+"%。"};
  const total=sum(items,"current");
  const amounts=items.map(g=>g.current+g.paid);
  const targets=gapShares(total+paid,left,items.map(g=>g.weight),amounts);
  const lines=items.map((g,i)=>{
    const row=g.funds.find(r=>g.code&&r.code===g.code&&r.group===g.group);
    const status=row?availability(row,day):"unknown";
    const target=targets[i];
    let reason="";
    if(!target)reason=left?"无需新增":"没有剩余预算";
    else if(g.group==="other")reason="先核对投资方向";
    else if(!row||row.partial||!/^\d{6}$/.test(row.code))reason="请选择完整份额";
    else if(status==="closed")reason="暂停申购";
    else if(!["open","capped"].includes(status))reason="请核对今日状态";
    else if(!["auto","buy"].includes(row.method))reason="请选择购买方式";
    else if(!amountOK(row.minimum))reason="请填起购额";
    else if(status==="capped"&&!amountOK(row.limit))reason="请填剩余额度";
    const amount=reason?0:allowed(row,target,day);
    if(!reason)reason=amount===0?"未达起购额":amount<target?"受剩余额度限制":"已核对";
    return {group:g.group,row,weight:g.weight,target,amount,held:target-amount,reason,
      current:g.current,paid:g.paid,after:amounts[i]+amount};
  });
  const placed=sum(lines,"amount");
  return {lines,day,gross,reserve,paid,left,placed,held:left-placed,total,after:total+paid+placed};
}

function stepIsoDay(iso, deltaDays=1){
  const t=Date.parse(iso+"T00:00:00Z");
  if(!Number.isFinite(t))return iso;
  return new Date(t+deltaDays*86400000).toISOString().slice(0,10);
}
function isFundOpenDay(iso, market="CN"){
  const d=new Date(iso+"T00:00:00Z");
  const w=d.getUTCDay();
  if(w===0||w===6)return false;
  if(tradingDates.CN?.[iso])return false;
  if(market==="US"&&tradingDates.US?.[iso])return false;
  if(market==="HK"&&tradingDates.HK?.[iso])return false;
  return true;
}
function addFundTradingDays(iso, count, market="CN"){
  let cur=iso, left=Math.max(0,count), guard=0;
  while(left>0&&guard<120){
    cur=stepIsoDay(cur,1);
    if(isFundOpenDay(cur,market))left--;
    guard++;
  }
  return cur;
}
export function settlementProfile(group){
  const bucket=groups[group]?.[1];
  if(bucket==="us")return {confirmDays:2,market:"US",tag:"T+2 确认",note:"跨境 QDII，通常 T+2 交易日确认（遇美股休市顺延）"};
  if(bucket==="hk")return {confirmDays:2,market:"HK",tag:"T+2 确认",note:"港股/跨境联接，通常 T+2 交易日确认（遇港股休市顺延）"};
  return {confirmDays:1,market:"CN",tag:"T+1 确认",note:"境内基金，15:00 前按当日净值通常 T+1 确认"};
}
// Build a deterministic multi-day split schedule for capped subscriptions (e.g. QDII daily limits).
// Never assumes unverified limits or creates orders below the user-confirmed minimum.
export function buildCapSchedule(plan, {maxBatches=15}={}){
  if(!plan||plan.error||!Array.isArray(plan.lines))return {items:[],totalDays:0,hasCappedSplit:false};
  const items=[];
  for(const l of plan.lines){
    if(!l.row||l.target<=0||l.amount<=0)continue;
    const prof=settlementProfile(l.group);
    const firstExec=isFundOpenDay(plan.day,prof.market)?plan.day:addFundTradingDays(plan.day,1,prof.market);
    const firstConfirm=addFundTradingDays(firstExec,prof.confirmDays,"CN");
    const batches=[{step:1,date:firstExec,confirmDate:firstConfirm,amount:l.amount,rolled:firstExec!==plan.day}];
    let totalDays=1, unbuyableTail=0, truncatedDays=0;
    const cap=l.row.status==="capped"&&Number.isSafeInteger(l.row.limit)&&l.row.limit>0?l.row.limit:null;
    const minBuy=Number.isSafeInteger(l.row.minimum)&&l.row.minimum>0?l.row.minimum:0;
    if(l.held>0&&cap&&cap>=minBuy){
      let rem=l.held, cursor=firstExec;
      while(rem>0&&totalDays<90){
        const chunk=Math.min(rem,cap);
        if(chunk<minBuy){unbuyableTail=rem;break;}
        cursor=addFundTradingDays(cursor,1,prof.market);
        totalDays++;
        if(batches.length<maxBatches){
          batches.push({step:totalDays,date:cursor,confirmDate:addFundTradingDays(cursor,prof.confirmDays,"CN"),amount:chunk});
        }else{
          truncatedDays++;
        }
        rem-=chunk;
      }
    }
    items.push({
      group:l.group,code:l.row.code,name:l.row.name,method:l.row.method,
      target:l.target,todayAmount:l.amount,held:l.held,dailyCap:cap,minimum:minBuy,
      totalDays,truncatedDays,unbuyableTail,confirmDays:prof.confirmDays,
      confirmTag:prof.tag,settlementNote:prof.note,batches,isSplit:totalDays>1
    });
  }
  const totalDays=items.reduce((m,x)=>Math.max(m,x.totalDays),0);
  return {items,totalDays,hasCappedSplit:items.some(x=>x.isSplit)};
}
