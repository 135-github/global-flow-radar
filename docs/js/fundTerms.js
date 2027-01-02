import {references as published,referenceDay} from "./fundTermsData.js";

// A private file may include additional dated research, independent of the saved account.
const extra=globalThis.location?.protocol==="file:"&&document.getElementById("local-fund-book")&&document.getElementById("local-fund-sources")?.textContent;
const references=extra?{...JSON.parse(extra),...published}:published;

// The Jan 1 reference has some pre-transition rates. These are dated manager
// schedules for personal purchases via distributors, never a channel quote.
const retailSchedules = [
  [code=>"https://www.efunds.com.cn/fund/"+code+".shtml",{
    "007364":100,"009051":500,"110020":500,"110026":500,"013308":1000,
    "017937":1000,"022459":500,"025497":500,"027858":500,"161125":500,"161130":500,
  },{"007365":.1,"009052":.1}],
  [code=>"https://www.bosera.com/fund/"+code+".html",{
    "021550":500,"050025":500
  },{"021551":.2,"006075":.2}],
  [code=>"https://www.cifm.com/fund/"+code+"/index.html",{
    "017641":1000,"019172":500
  },{"019305":.2,"019173":.2}]
];
const schedules=new Map();
for(const [url,frontLoads,firstYearFees] of retailSchedules){
  for(const [code,cap] of Object.entries(frontLoads))
    schedules.set(code,{schedule:url(code),standard:.30,cap});
  for(const [code,service] of Object.entries(firstYearFees))
    schedules.set(code,{schedule:url(code),standard:0,cap:null,firstYear:true,service});
}

export function publicTerms(row) {
  if(!row || row.partial || !/^\d{6}$/.test(row.code))return null;
  const item=references[row.code];
  if(!item||item.group!==row.group)return null;
  const update=item.checked==="2027-01-01"&&schedules.get(row.code);
  if(update)return {...item,...update,feeDay:"2027-01-02",redemption:[[0,1.5],[7,0]]};
  return item;
}

export function withTerms(samples){
  const result=samples.slice(),seen=new Set(samples.map(s=>s.code));
  for(const [code,{name,group}] of Object.entries(references)){
    if(!seen.has(code))result.push({code,name,group});
  }
  return result.map(row=>{
    const t=publicTerms(row);
    if(!t)return row;
    const {management,custody,service,firstYear}=t;
    return {...row,management,custody,service,firstYear};
  });
}

export const annualRate=t=>+(t.management+t.custody+t.service).toFixed(4);
// A year of service fee per purchase for classes that stop charging after year one.
export function costInCents(amount,months,annual,buy,sell,t){
  const net=amount/(1+buy/100);
  const waived=t?.firstYear && annual===annualRate(t)?t.service*Math.max(0,months-12):0;
  return Math.round(amount-net+net*((annual*months-waived)/12+sell)/100);
}

// Keep the reference scenario separate from a confirmed dealer quote and eligibility.
export function illustration(row,amount,months){
  const t=publicTerms(row);
  if(!t||!Number.isSafeInteger(amount)||amount<1||amount>1e12||
    !Number.isInteger(months)||months<1||months>600||t.cap&&amount>=t.cap*1e6)return null;
  const days=Math.floor(months*365/12);
  const sell=t.redemption.filter(([from])=>from<=days).at(-1)[1];
  const annual=annualRate(t);
  return {sell,annual,buy:t.standard,cost:costInCents(amount,months,annual,t.standard,sell,t)};
}
export {referenceDay};

// Keep channel eligibility separate from dated, publicly observable facts.
export function marketExplanation(group) {
  if(["bond","bank","long","medium","short","pure","bonds"].includes(group))return ["看久期与利率","债券不适用股票市盈率和市净率。久期越长，价格通常对利率变化越敏感。请结合用钱日期看历史回撤和赎回到账时间。"];
  if(group==="gold")return ["看金价与汇率","黄金没有企业盈利或账面净资产，不计算市盈率和市净率。可对照基金历史波动和人民币金价。"];
  return ["无同指数估值序列","当前没有通过日期和指数代码校验的估值序列。基金净值的高低无法说明指数贵不贵。"];
}
export function historyReason(row,years){
  const t=publicTerms(row);
  if(!t)return "无匹配的历史记录";
  return t.periods[years]?"个别份额有历史记录，缺同区间对照":"没有完整的 "+years+" 年可比记录";
}
export function channelText(row){
  const t=publicTerms(row);
  return t?.agency==="listed"?"蚂蚁基金在代销名录内 · "+t.checked:
    t?.agency==="remark"?"代销名录附有限制条款":"本批未取得该份额的代销名录";
}
