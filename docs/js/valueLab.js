import {fresh} from "./discovery.js";
import {today} from "./fundBook.js";

const positive=v=>Number.isFinite(v)&&v>0;
const month=s=>Number(s.slice(0,4))*12+Number(s.slice(5,7));
function stats(rows,k,now){
  const v=rows.map(r=>r[k]).filter(positive).sort((a,b)=>a-b);
  const n=v.length;
  if(n<Math.ceil(rows.length*.8)||!rows.slice(-2).some(r=>positive(r[k])))return null;
  return {n,median:(v[(n-1)>>1]+v[n>>1])/2,rank:100*v.filter(m=>m<=now).length/n};
}

// Both windows end in the last completed month. Missing or loss-making months
// stay visible as gaps. A five-year label never silently means a shorter window.
export function historyWindow(c,data,years=5,day=today()){
  const block=data?.multiples,series=block?.series?.[c.card.code],dates=block?.dates;
  if(!c.priceReady||!fresh(data?.day,day)||![3,5].includes(years)||
      !Array.isArray(dates)||!Array.isArray(series)||series.length!==dates.length||
      data.errors?.some(e=>e.startsWith("multiples/calendar/")))return null;
  const end=month(data.day),length=years*12,points=Array.from({length},()=>({day:null,pe:null,pb:null}));
  for(let i=0;i<dates.length;i++){
    const d=dates[i],slot=month(d)-end+length;
    if(!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(slot)||slot>=length||i&&month(dates[i-1])>=month(d))return null;
    if(slot<0)continue;
    const [pe,pb]=series[i]||[];
    points[slot]={day:d,pe:positive(pe)?pe:null,pb:positive(pb)?pb:null};
  }
  const pe=stats(points,"pe",c.card.pe),pb=stats(points,"pb",c.card.pb);
  if(!pe||!pb||!positive(c.card.close)||!positive(c.card.pe)||!positive(c.card.pb))return null;
  const low=pe.rank<=20&&pb.rank<=20;
  return {points,pe,pb,low,years};
}

export function review(c,data,day=today()){
  const history=historyWindow(c,data,5,day);
  const risks=[];
  if(c.qualityReady){
    const {current:t,card}=c,last=card.annual.at(-1);
    if(t.core<=0||t.growth< -15)risks.push("扣非利润亏损或同比降幅超过 15%，盈利继续下降会抬高市盈率");
    if(t.cash<=0||c.cash<3)risks.push("本期经营现金流未转正，或五年中不足三年能覆盖利润");
    if(last.cash<=last.capex)risks.push("最近一年经营现金不足以留下正的自由现金流");
    if(t.debt>60)risks.push("负债率超过 60%，需核对到期债务和融资成本");
    if(c.payout>85||Number.isFinite(c.coverage)&&c.coverage<1)risks.push("估算派息率偏高或现金不足以覆盖分配和付息，需复核分红来源");
  }
  const discounted=!!(c.cheap||history?.low);
  return {history,risks,ownLow:!!history?.low,trap:!!(discounted&&risks.length),
    candidate:!!(history?.low&&c.cheap&&c.quality&&c.dividend&&!risks.length)};
}

// Stress assumptions are not estimates of future earnings or intrinsic value.
// Cap each historical multiple at its current industry median before applying the haircut.
export function stress(c,window,shock,discount){
  if(!window||!c.quality||c.risks?.length||![shock,discount].every(x=>Number.isInteger(x)&&x>=0&&x<=50))return null;
  const {close,pe,pb,multiples:m}=c.card;
  if(![close,pe,pb,m?.pe?.median,m?.pb?.median,window.pe.median,window.pb.median].every(positive))return null;
  const earnings=close/pe*(1-shock/100)*Math.min(m.pe.median,window.pe.median);
  const book=close/pb*Math.min(m.pb.median,window.pb.median);
  const line=Math.min(earnings,book)*(1-discount/100);
  return {earnings,book,line,change:(line/close-1)*100};
}

// A fixed, present-day basket, not reconstructed historical constituents.
export function trendEvidence(companies,code){
  const pool=companies.filter(c=>c.qualityReady&&c.links.some(l=>l.code===code));
  const link=c=>c.links.find(l=>l.code===code);
  const last=Math.max(...pool.map(c=>c.card.annual.at(-1).year));
  const sample=pool.filter(c=>c.card.annual.at(-1).year===last);
  const n=sample.length,weight=sample.reduce((v,c)=>v+link(c).weight,0);
  if(n<3||weight<10)return {n,weight,valid:false};
  const yearly=[1,2,3,4].map(i=>({year:last-4+i,count:sample.filter(c=>{
    const prev=c.card.annual[i-1],r=c.card.annual[i];
    return r.core>0&&r.core>prev.core&&r.cash>r.capex;
  }).length}));
  const supporting=sample.filter(c=>c.current.core>0&&c.current.growth>0&&c.current.cash>0);
  return {n,weight,valid:true,yearly,sample,day:link(sample[0]).day,
    period:sample[0].current.period,count:supporting.length};
}
