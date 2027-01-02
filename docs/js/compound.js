import {positiveGap} from "./fundMath.js";
import {allowed,apportion,availability,groups,summary,sum,today} from "./fundBook.js";
import {fresh,research,usable} from "./discovery.js";
import {paths,disclosure} from "./fundPaths.js";
import {progress} from "./fundResearch.js";

export const portfolios={
  "110020":"large","009051":"dividend","110026":"gem","017937":"medical","013308":"hktech","022459":"broad",
  "161125":"sp","161130":"nas",
  ...Object.fromEntries(Object.values(paths).filter(f=>["cn","us"].includes(f.kind)).map(f=>[f.base,f.group]))
};
const baseCodes={"007339":"110020","009052":"009051","012860":"161125"};
const underlying=code=>paths[code]?.base||baseCodes[code]||code;
export const classGroup=code=>portfolios[underlying(code)];
export const defensive=(data,code,day=today())=>["gold","bond"].includes(paths[code]?.kind)?disclosure(data,code,day,fresh):null;
const exact=(row,group)=>!row.partial&&row.group===group;
const stockCode=v=>/^\d{5,6}$/.test(v);
const usableWeight=x=>Number.isFinite(x)&&x>0&&x<=100;

// Only combine reports sharing the same date and ETF. Never normalize the visible names to 100%.
export function lookThrough(data,code,day=today()){
  const base=underlying(code);
  if(!Object.hasOwn(portfolios,base))return null;
  const item=(section)=>{
    const row=data?.[section]?.[base];
    if(!row||!fresh(data.day,day)||!fresh(row.day,day,160)||
      data.errors?.some(e=>e.startsWith(section+"/"+base+"/")))return null;
    return row;
  };
  if(base==="161125"||base==="161130"){
    const row=item("overseas"),etf=base==="161130"?"159696":null;
    if(!row||row.checked!==data.day||row.etf!==etf||!usableWeight(row.portion)||(!etf&&row.portion!==100)||
       !Array.isArray(row.stocks)||row.stocks.length!==10||new Set(row.stocks.map(s=>s.code)).size!==10||
       row.stocks.some(r=>!/^[A-Z][A-Z.-]{0,8}$/.test(r.code)||!usableWeight(r.weight))||sum(row.stocks,"weight")>100)return null;
    const stocks=row.stocks.map(r=>{
      const weight=r.weight*row.portion/100;
      return {...r,weight,direct:etf?0:weight,via:etf?weight:0};
    }).sort((a,b)=>b.weight-a.weight);
    return {code,base,day:row.day,etf,portion:row.portion,stocks,cover:sum(stocks,"weight"),us:true};
  }
  const path=disclosure(data,code,day,fresh);
  if(paths[code]&&!path)return null;
  const report=path?{...path,weight:path.portion}:item("feeders"),pos=path||item("positions");
  if(!report||!pos||report.day!==pos.day||pos.etf!==report.etf||!usableWeight(report.weight)||
      !Array.isArray(report.direct)||!Array.isArray(pos.top)||!pos.top.length)return null;
  const map=new Map();
  for(const [rows,key,scale] of [[report.direct,"direct",1],[pos.top,"via",report.weight/100]]){
    const codes=new Set();
    for(const r of rows){
      if((!path&&!stockCode(r.code))||codes.has(r.code)||!usableWeight(r.weight))return null;
      codes.add(r.code);
      const id=r.code==="GOOG"?"GOOGL":r.code;
      const p=map.get(id)||{code:id,name:id==="GOOGL"?"Alphabet（谷歌母公司）":r.name,via:0,direct:0};
      p[path&&!pos.etf?"direct":key]+=r.weight*scale;
      p.weight=p.via+p.direct;
      map.set(id,p);
    }
  }
  const stocks=[...map.values()].sort((a,b)=>b.weight-a.weight);
  const cover=sum(stocks,"weight");
  if(!(cover>0&&cover<=100))return null;
  return {code,base,day:report.day,etf:pos.etf,portion:report.weight,stocks,cover,us:path?.kind==="us"};
}

export function overlap(a,b){
  if(!a||!b||a.day!==b.day)return null;
  if(a.base===b.base)return {same:true,common:[],weight:null};
  const other=new Map(b.stocks.map(r=>[r.code,r.weight]));
  const common=a.stocks.filter(r=>other.has(r.code)).map(r=>({code:r.code,name:r.name,
    a:r.weight,b:other.get(r.code),weight:Math.min(r.weight,other.get(r.code))})).sort((x,y)=>y.weight-x.weight);
  return {same:false,common,weight:sum(common,"weight")};
}

export function exposure(rows,data,day=today()){
  const s=summary(rows),matches=[],unmatched=[],separate=[];
  for(const row of s.held){
    const other=defensive(data,row.code,day);
    if(other&&exact(row,paths[row.code].group)){separate.push({row,other});continue;}
    const f=lookThrough(data,row.code,day);
    if(!f||!exact(row,portfolios[f.base])){unmatched.push(row);continue;}
    matches.push({row,f});
  }
  const stamp=matches.map(m=>m.f.day).sort().at(-1),map=new Map(),used=[];
  for(const {row,f} of matches){
    if(f.day!==stamp){unmatched.push(row);continue;}
    used.push(row);
    for(const item of f.stocks){
      const stock=map.get(item.code)||{code:item.code,name:item.name,amount:0,legs:[]};
      const amount=row.amount*item.weight/100;
      stock.amount+=amount;
      stock.legs.push({code:row.code,name:row.name,amount});
      map.set(stock.code,stock);
    }
  }
  const stocks=[...map.values()].sort((a,b)=>b.amount-a.amount);
  const known=sum(stocks,"amount");
  return {...s,used,unmatched,separate,stocks,known,day:stamp,unknown:s.total-known};
}

export function marketLevel(m){
  if(!m)return "无同期估值";
  if(Math.max(m.peRank,m.pbRank)<=20)return "两项偏低";
  if(Math.min(m.peRank,m.pbRank)>=80)return "两项偏高";
  if(Math.abs(m.peRank-m.pbRank)>=40)return "分歧较大";
  return "未到两端";
}

// Three scenarios share targets. A valuation tilt never creates a position beyond its target gap.
export function depositOptions(rows,targets,budget,data,day=today()){
  if(!Number.isSafeInteger(budget)||budget<=0||budget>1e10||!targets?.length||
      targets.some(t=>!Number.isInteger(t.pct)||t.pct<0)||sum(targets,"pct")!==100||
      new Set(targets.map(t=>t.group)).size!==targets.length)return null;
  const total=sum(rows,"amount");
  const lines=targets.map(t=>{
    const pool=rows.filter(r=>r.group===t.group);
    const amount=sum(pool,"amount");
    const selected=pool.filter(r=>r.focus||r.guidePick||r.route);
    const row=selected.length===1?selected[0]:pool.length===1?pool[0]:null;
    const key=Object.keys(portfolios).find(k=>portfolios[k]===t.group);
    const index=t.group==="lowvol"?"hl100":research[key]?.[0];
    const market=index?usable(data,"markets",index,day):null;
    const level=marketLevel(market);
    const factor=level==="两项偏低"?11:level==="两项偏高"?9:10;
    const gap=Number(positiveGap(total+budget,t.pct,amount)/100n);
    return {...t,row,amount,market,factor,gap,flag:row?.code&&!row.partial?availability(row,day):"unknown"};
  });
  const fixed=apportion(budget,lines.map(l=>l.pct));
  const gap=apportion(budget,lines.map(l=>l.gap));
  const tilt=apportion(budget,lines.map(l=>BigInt(l.gap)*BigInt(l.factor)));
  const spent=[0,0,0];
  lines.forEach((l,i)=>{
    l.plans=[fixed[i],Math.min(l.gap,gap[i]),Math.min(l.gap,tilt[i])].map((plan,j)=>{
      const buy=l.flag==="unknown"?0:allowed(l.row,plan,day);
      spent[j]+=buy;
      return {plan,buy};
    });
  });
  return {lines,spent,reserved:spent.map(n=>budget-n)};
}

// A cash flow is assumed to happen at the close, after that day's return.
// No interpolation across missing valuation dates.
export function ledger(events=[]){
  const result=progress(events);
  if(!result.end)return {...result,notice:"先记一笔期初市值",months:[]};
  const dates=new Set(result.points.map(p=>p.date));
  const flows=new Map();
  let net=0;
  for(const e of events){
    if(e.date>result.end.date||e.kind==="value")continue;
    const n=e.kind==="in"?e.amount:-e.amount;
    net+=n;
    flows.set(e.date,(flows.get(e.date)||0)+n);
  }
  const months=[];
  let opening=1,value=1,high=1,drawdown=0,prior=result.points[0],underwater=null;
  let notice=result.points.length<2?"再记一次日终市值即可开始比较":"";
  const missing=[...flows.keys()].filter(d=>!dates.has(d));
  if(missing.length)notice="缺少资金进出当日的日终市值，首个缺口为 "+missing[0];
  const monthly=new Map();
  for(const p of result.points){
    const key=p.date.slice(0,7);
    const first=monthly.get(key)?.start||prior;
    monthly.set(key,{start:first,end:p});
    if(p!==prior&&!notice){
      const before=p.amount-(flows.get(p.date)||0);
      if(prior.amount<=0||before<0)notice="市值为零或资金进出与市值不符，暂缓计算";
      else{
        // Alternative convention changes only the timing of external contributions.
        const deposit=p.paid-prior.paid;
        opening*=(before+deposit)/(prior.amount+deposit);
        value*=before/prior.amount;
        high=Math.max(high,value);
        drawdown=Math.min(drawdown,value/high-1);
        if(value>=high)underwater=null;
        else underwater??=prior.date;
      }
    }
    prior=p;
  }
  for(const [month,{start,end}] of monthly){
    if(start.date===end.date)continue;
    months.push({month,start,end,inflow:end.paid-start.paid,out:end.drawn-start.drawn,
      dividend:end.dividends-start.dividends,profit:end.profit-start.profit});
  }
  const twr=notice?null:(value-1)*100;
  const twrAnnual=twr!=null&&result.days>=365&&value>0?(Math.pow(value,365/result.days)-1)*100:null;
  const behaviorAlpha=result.rate!=null&&twrAnnual!=null?result.rate-twrAnnual:null;
  const simpleReturn=result.end.basis>0?(result.end.profit/result.end.basis)*100:null;
  return {...result,notice,net,months:months.reverse(),flows,
    twr,twrAnnual,behaviorAlpha,simpleReturn,
    openingTwr:notice?null:(opening-1)*100,drawdown:notice?null:drawdown*100,underwater:notice?null:underwater};
}

// Compute portfolio weighted annual expense ratio (management + custody + service)
// and quantify 10Y / 20Y compounding savings vs a typical active fund fee benchmark.
export function portfolioFeeDrag(rows=[], catalog=[], {grossReturn=0.07, benchmarkFee=1.45}={}){
  const held=rows.filter(r=>r.amount>0);
  const total=sum(held,"amount");
  if(!total)return null;
  const byCode=new Map(catalog.map(f=>[f.code,f]));
  let covered=0, weightedFee=0;
  for(const r of held){
    let annual=Number.isFinite(r.profile?.annual)?r.profile.annual:null;
    if(annual==null&&r.code){
      const ref=byCode.get(r.code);
      if(ref&&Number.isFinite(ref.management)&&Number.isFinite(ref.custody)){
        annual=ref.management+ref.custody+(Number.isFinite(ref.service)?ref.service:0);
      }
    }
    if(annual!=null&&annual>=0&&annual<=10){
      covered+=r.amount;
      weightedFee+=r.amount*annual;
    }
  }
  if(!covered)return null;
  const weightedFeePct=weightedFee/covered;
  const feeGapPct=benchmarkFee-weightedFeePct;
  const project=(yrs)=>{
    const low=total*Math.pow(1+grossReturn-weightedFeePct/100,yrs);
    const high=total*Math.pow(1+grossReturn-benchmarkFee/100,yrs);
    return Math.round(low-high);
  };
  return {
    total,covered,coveredRatio:covered/total,
    weightedFeePct,benchmarkFeePct:benchmarkFee,feeGapPct,
    annualSavedFen:Math.round(total*Math.max(0,feeGapPct)/100),
    savedIn10Y:project(10),savedIn20Y:project(20)
  };
}

// Local-only reference NAV drift since each fund's last verified date.
// Strictly read-only, never mutates book.rows, and refuses gap-broken series.
export function localNavEstimate(rows=[], discoveryDaily=null){
  const dailyMap=discoveryDaily?.daily||discoveryDaily?.comparison?.daily||null;
  const held=rows.filter(r=>r.amount>0);
  if(!dailyMap||!held.length)return null;
  let totalBase=0, totalEstimated=0, coveredCount=0, latestNavDay="";
  const items=[];
  for(const r of held){
    const series=r.code?dailyMap[r.code]:null;
    const anchor=r.checked;
    if(!Array.isArray(series)||!series.length||!anchor||!/^\d{4}-\d\d-\d\d$/.test(anchor))continue;
    let mult=1, lastDay=anchor, steps=0, broken=false;
    for(const [d,chg] of series){
      if(d<=anchor)continue;
      if(Date.parse(d)-Date.parse(lastDay)>20*86400000||!Number.isFinite(chg)||chg<=-0.6){broken=true;break;}
      mult*=1+chg;
      lastDay=d;
      steps++;
    }
    if(broken||!steps)continue;
    const est=Math.round(r.amount*mult);
    totalBase+=r.amount;
    totalEstimated+=est;
    coveredCount++;
    if(lastDay>latestNavDay)latestNavDay=lastDay;
    items.push({code:r.code,name:r.name,anchor,lastDay,base:r.amount,estimated:est,delta:est-r.amount,pct:(mult-1)*100});
  }
  if(!coveredCount)return null;
  return {totalBase,totalEstimated,estimatedDelta:totalEstimated-totalBase,coveredCount,totalHeld:held.length,latestNavDay,items};
}

// Dual-tone compounding trajectory SVG: Net Principal vs Total Balance (golden profit band).
export function compoundingCurveSvg(points=[]){
  if(!Array.isArray(points)||points.length<2)return "";
  const vals=points.flatMap(p=>[p.amount,p.basis]);
  const lo=Math.min(...vals)*0.96, hi=Math.max(...vals)*1.04;
  const span=Math.max(1,hi-lo);
  const w=500, h=148, padX=8, padY=12;
  const t0=Date.parse(points[0].date), tSpan=Math.max(86400000,Date.parse(points.at(-1).date)-t0);
  const xOf=d=>padX+(w-2*padX)*(Date.parse(d)-t0)/tSpan;
  const yOf=v=>h-padY-(h-2*padY)*(v-lo)/span;
  const balPts=points.map(p=>`${xOf(p.date).toFixed(1)},${yOf(p.amount).toFixed(1)}`);
  const basPts=points.map(p=>`${xOf(p.date).toFixed(1)},${yOf(p.basis).toFixed(1)}`);
  const areaPoly=[...balPts,...basPts.slice().reverse()].join(" ");
  return `<div class="cp-curve-wrap"><svg class="cp-curve-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="本金与复利市值双色演化图">
    <polygon points="${areaPoly}" fill="var(--cp-band,rgba(198,159,88,.22))"/>
    <polyline points="${basPts.join(" ")}" fill="none" stroke="var(--text-sec)" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>
    <polyline points="${balPts.join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  </svg><div class="cp-curve-legend"><span><i class="is-bal"></i>期末总市值</span><span><i class="is-bas"></i>累计净投入（虚线）</span><span><i class="is-band"></i>复利收益带</span></div></div>`;
}

// Compare only shared NAV dates while compounding every disclosed daily change
// (including dates on which only one market traded).
export const indexes=[["110020","沪深300"],["161125","标普500人民币"],["007364","短期政金债"]];
export function historical(series,years=3){
  const paths=indexes.map(([code])=>series?.[code]);
  if(![1,3,5].includes(years)||paths.some(a=>!a?.length))return null;
  const sets=paths.map(p=>new Set(p.map(([d])=>d)));
  const common=paths[0].map(([d])=>d).filter(d=>sets.every(a=>a.has(d)));
  const last=common.at(-1);
  if(!last)return null;
  const dates=common.filter(d=>Date.parse(last)-Date.parse(d)<=years*365.25*86400000);
  if(dates.length<years*145||Date.parse(last)-Date.parse(dates[0])<(years*365-15)*86400000)return null;
  const tracks=paths.map(path=>{
    let v=100,peak=100,dd=0,prior=dates[0];
    const points=new Map([[prior,100]]);
    for(const [d,r] of path){
      if(d<=dates[0]||d>last)continue;
      if(Date.parse(d)-Date.parse(prior)>15*86400000||d<=prior||!Number.isFinite(r)||r<=-1)return null;
      v*=1+r;peak=Math.max(v,peak);dd=Math.min(dd,100*(v/peak-1));
      points.set(d,v);prior=d;
    }
    return {values:dates.map(d=>points.get(d)),dd};
  });
  return tracks.every(Boolean)?{dates,tracks}:null;
}

// Simulate identical dated cash flows, at the observed NAV close. No entry or exit charges.
export function benchmark(events,series){
  const {points,end,flows}=ledger(events);
  if(!end||points.length<2)return {reason:"需两次市值记录"};
  if(!series?.length)return {reason:"没有可用净值序列"};
  const start=points[0],dates=new Set(series.map(([d])=>d));
  for(const d of [start.date,...flows.keys(),end.date])if(!dates.has(d))return {reason:d+" 无同日净值"};
  let amount=start.amount,last=start.date;
  for(const [d,change] of series){
    if(d<=start.date||d>end.date)continue;
    if(Date.parse(d)-Date.parse(last)>15*86400000||d<=last||!Number.isFinite(change)||change<=-1)
      return {reason:"净值序列存在缺口"};
    amount=amount*(1+change)+(flows.get(d)||0);
    if(amount<0)return {reason:"模拟资产不足以按日取出"};
    last=d;
  }
  if(last!==end.date)return {reason:"净值尚未更新"};
  return {amount:Math.round(amount),profit:Math.round(amount)-end.basis,diff:end.amount-Math.round(amount)};
}
