import {positiveGap} from "./fundMath.js";
import {allowed,apportion,availability,groups,sum,today} from "./fundBook.js";

export const markets={cyb:"创业板指",zzyl:"中证医疗",hstech:"恒生科技",hs300:"沪深300",zzhl:"中证红利",hl100:"红利低波100",hsi:"恒生指数",zz500:"中证500",kc50:"科创50"};
export const research={
  "110026":["cyb","高端制造与算力","观察储能和光通信订单能否带动扣非利润、经营现金流一起增长。","若扩产快于需求、应收增长快于收入，低估值可能反映利润见顶。"],
  "017937":["zzyl","医疗服务与器械","观察设备更新、诊疗量和应收回款能否持续改善。","集采降价、医院预算收紧或回款放缓都可能抵消需求增长。"],
  "013308":["hstech","港股科技","观察云业务增长能否覆盖新增算力投入，重点看自由现金流。","海外利率、汇率、竞争与资本开支都可能拖累回报。2026 年 12 月指数扩容，前后结构有变。"],
  "110020":["hs300","大盘核心资产","检验龙头企业利润、资本回报与股东分配能否共同增长。","大公司也可能遭遇盈利下修，留意与其他宽基重复。"],
  "009051":["zzhl","分红与现金流","看多年的经营现金能否覆盖资本开支、派息和付息。","高股息可能来自价格下跌，周期行业利润回落时分红可能减少。"],
  "022459":[null,"跨行业宽基","观察更多行业能否共同改善盈利能力。","留意与沪深300的重仓重叠，缺少自身估值时不套用其他指数。"],
  "161130":[null,"美国成长企业","看科技企业的盈利增速与资本开支能否匹配，结合标普500对照集中度。","汇率、跨境额度和头部企业集中度均可能影响实际回报。"],
  "161125":[null,"美国大盘","跟踪企业盈利、美元汇率和利率变化。","需核对跨境额度。人民币计价回报可能受到汇率拖累。"],
  "007364":[null,"短期政策性金融债","关注利率、久期、信用与赎回到账规则。","市场利率上行可能导致净值回撤，债基不保本。"]
};
export const fresh=(stamp,day,limit=5)=>{
  const age=(Date.parse(day)-Date.parse(stamp))/86400000;
  return age>=0&&age<=limit;
};
export function usable(data,section,key,day=today()) {
  // This dated supplement is only for the batch built before the 930955 collector.
  const supplement=section==="markets"&&key==="hl100"&&data?.batch_id==="e6d5f08508f8e822"&&
    data.day==="2026-12-31"&&!Object.hasOwn(data.markets||{},key);
  const row=supplement?{code:"930955",day:data.day,end:data.day,start:"2020-02-04",samples:1680,
    source:"ETF.run",method:"equal",pe:12.07,peRank:97.38,pb:1.05,pbRank:84.35,peMedian:10.19,pbMedian:.96,yieldTTM:4.61}:data?.[section]?.[key];
  if(!row||data.errors?.some(e=>e.startsWith(section+"/"+key+"/"))||!fresh(data.day,day)||
    !fresh(row.day,day,section==="positions"?160:section==="funds"?10:5))return null;
  if(section==="markets"&&(![row.pe,row.pb].every(v=>Number.isFinite(v)&&v>0)||
    ![row.peRank,row.pbRank].every(v=>Number.isFinite(v)&&v>=0&&v<=100)||!(row.samples>=52)))return null;
  if(section==="markets"&&key==="hl100"&&(row.code!=="930955"||row.method!=="equal"||row.source!=="ETF.run"||
    !Number.isInteger(row.samples)||row.samples<252||!(row.start<row.end&&row.end===row.day&&row.day<=data.day)||
    ![row.peMedian,row.pbMedian].every(x=>Number.isFinite(x)&&x>0)))return null;
  return row;
}
export const low=m=>!!m&&m.peRank<=20&&m.pbRank<=20;
const valid=Number.isFinite;
const peer=m=>m?.n>=5&&valid(m.median)&&m.median>0;
const all=(rows,fields)=>rows.every(r=>fields.every(k=>valid(r[k])));

// All decision flags are conjunctions. Unknown evidence never counts as a positive.
export function evaluate(card,current,day,period,clear=true) {
  const rows=card.annual||[], end=Number(day.slice(0,4))-1;
  const last=day.slice(5)>="05-01"||rows.at(-1)?.year===end?end:end-1;
  const disclosed=rows.length===5&&rows.every((r,i)=>r.year===last-4+i&&
    [r.notice,r.cash_notice].every(t=>t>=r.year+"-12-31"&&t<=day));
  const complete=disclosed&&all(rows,["profit","core","roe","ratio","cash","capex","distributions"])&&
    rows.every(r=>r.capex>=0&&r.distributions>=0);
  const interim=current?.period===period&&!!period&&current.notice>=period&&current.notice<=day&&
    all([current],["debt","core","growth","cash"]);
  const median=complete?rows.map(r=>r.roe).sort((a,b)=>a-b)[2]:null;
  const profit=complete?rows.filter(r=>r.profit>0&&r.core>0).length:null;
  const cash=complete?rows.filter(r=>r.cash>0&&r.ratio>=1).length:null;
  const free=complete?rows.map(r=>r.cash-r.capex):[];
  const spent=complete?sum(rows,"distributions"):null;
  const coverage=spent>0?free.reduce((a,b)=>a+b,0)/spent:null;
  const events=(card.dividends?.events||[]).filter(e=>e.day<=day&&valid(e.cash)&&e.cash>0);
  const paid=Array.from({length:5},(_,i)=>end-4+i).filter(y=>events.some(e=>e.day.slice(0,4)===String(y)));
  const y=card.dividends?.comparable?card.dividends.yield_pct:null;
  const payout=valid(y)&&valid(card.pe)&&card.pe>0?y*card.pe:null;
  const {pe,pb}=card.multiples||{},roe=card.quality?.roe;
  const financial=/银行|保险|证券|金融|信托/.test(card.board||"");
  const blocked=!clear||financial||!card.board||!card.name||card.name===card.code||/^(?:S?\*?ST)|退/i.test(card.name);
  const qualityReady=!blocked&&complete&&interim&&roe?.n>=5&&valid(roe.value)&&valid(roe.median);
  const reasons=qualityReady?[
    [profit!==5,"五年内存在亏损或扣非未盈利"],[cash<3,"经营现金覆盖利润不足三年"],
    [median<10,"五年净资产收益率中位低于 10%"],
    [free.filter(n=>n>0).length<4||free.at(-1)<=0,"自由现金流不够稳定"],
    [current.debt<0||current.debt>60,"资产负债率超出筛选范围"],[current.core<=0||current.growth< -15,"扣非亏损或利润下滑过快"],
    [current.cash<=0,"当期经营现金流未转正"],[roe.value<roe.median,"净资产收益率低于同行中位"]
  ].filter(([failed])=>failed).map(([,label])=>label):[];
  const quality=qualityReady&&!reasons.length;
  const comparable=!blocked&&peer(pe)&&peer(pb)&&valid(card.pe)&&valid(card.pb)&&card.pe>0&&card.pb>0;
  const priceReady=comparable&&valid(card.close)&&card.close>0;
  const cheap=comparable&&card.pe<=pe.median*.8&&card.pb<=pb.median;
  const dividend=!blocked&&paid.length===5&&coverage>=1&&free.at(-1)>0&&payout>0&&payout<=85&&
    !events.some(e=>e.url&&fresh(e.day,day,365));
  const growth=qualityReady&&current.growth>0&&rows.at(-1).core>rows[0].core&&rows[0].core>0;
  return {card,current,priceReady,reasons,profit,cash,median,paid,coverage,payout,y,financial,qualityReady,quality,cheap,dividend,growth,
    combined:quality&&cheap&&dividend};
}

export function universe(stock,data,day=today()){
  if(!Array.isArray(stock?.reports)||!stock?.library?.cards||stock.library.day!==stock.day)return [];
  const clear=fresh(stock.day,day)&&stock.financials_as_of===stock.day&&!stock.library.errors?.length;
  if(!data?.batch_id||stock.batch_id!==data.batch_id||data.day!==stock.day||data.period!==stock.library.period)data=null;
  const extra=data?.extra||[];
  const reports=new Map(stock.reports.map(r=>[r.code,r]));
  const links=new Map();
  for(const [code,pos] of Object.entries(data?.positions||{})){
    if(!Object.hasOwn(research,code)||!usable(data,"positions",code,day))continue;
    for(const p of pos.top){
      if(!links.has(p.code))links.set(p.code,[]);
      links.get(p.code).push({code,weight:p.weight,day:pos.day});
    }
  }
  return [...stock.library.cards,...extra].map(c=>{
    const original=!extra.includes(c);
    const result=evaluate(c,original?reports.get(c.code):c.current,stock.day,stock.library.period,
      clear&&(original||!data.errors?.some(e=>e.startsWith("extra/"))));
    return {...result,original,links:links.get(c.code)||[],strict:!!(original&&clear&&stock.screen?.complete&&
      stock.screen.day===stock.day&&stock.screen.qualified?.includes(c.code))};
  });
}

// Both classes hold the same portfolio. NAVs, fees and distributor checks are class-specific.
const relatedShare = {"110020":"007339","009051":"009052"};
export function participation(company, funds, rows, data, day=today(), positions=new Map()) {
  const routes=[];
  for (const link of company.links) {
    const portfolio=usable(data,"positions",link.code,day);
    if(!portfolio||portfolio.day!==link.day||!(link.weight>0 && link.weight<=100))continue;
    for(const code of [link.code,relatedShare[link.code]]) {
      if(!code)continue;
      const fund=funds.find(f=>f.code===code);
      if(!fund)continue;
      const i=rows.findIndex(r=>r.code===code),row=rows[i];
      const exact=row&&!row.partial&&row.group===fund.group;
      const status=exact?availability(row,day):"unknown";
      const allowed=status==="open"||(status==="capped"&&Number.isSafeInteger(row.limit)&&row.limit>0);
      const directory=directoryStatus(data,code,day);
      const market=usable(data,"markets",research[link.code][0],day);
      routes.push({fund,link,etf:portfolio.etf,market,directory,row,i,exact,status,allowed});
    }
  }
  for(const fund of funds){
    const pos=positions.get(fund.code);
    if(!pos||!fund.base||fund.kind!=="cn"||pos.base!==fund.base||pos.etf!==fund.etf)continue;
    const hold=pos.stocks.find(s=>s.code===company.card.code);
    if(!hold)continue;
    const i=rows.findIndex(r=>r.code===fund.code),row=rows[i];
    const exact=row&&!row.partial&&row.group===fund.group;
    const status=exact?availability(row,day):"unknown";
    const allowed=status==="open"||(status==="capped"&&Number.isSafeInteger(row.limit)&&row.limit>0);
    const market=fund.group==="large"?usable(data,"markets","hs300",day):
      fund.group==="lowvol"?usable(data,"markets","hl100",day):null;
    const link={code:pos.base,day:pos.day,weight:hold.weight};
    routes.push({fund,link,etf:pos.etf,market,row,i,exact,status,allowed,detail:hold,exposure:hold.weight});
  }
  for(const route of routes){
    route.exposure=positions.get(route.fund.code)?.stocks.find(r=>r.code===company.card.code)?.weight;
  }
  return routes.sort((a,b)=>Number(b.allowed)-Number(a.allowed)||
    Number(a.status==="closed")-Number(b.status==="closed")||
    Number(!!b.row)-Number(!!a.row)||(b.exposure||0)-(a.exposure||0)||b.link.weight-a.link.weight);
}

export function directoryStatus(data,code,day=today()) {
  const entry=data?.channels?.[code];
  if(!entry||!fresh(entry.day,day,1)||data.errors?.some(x=>x.startsWith("channels/"+code+"/")))return null;
  return ["listed","remark"].includes(entry.state)?entry:null;
}

export function valuationReadout(c) {
  const {pe,pb,close,multiples}=c.card;
  if(!c.priceReady)return null;
  const peMedian=multiples.pe.median,pbMedian=multiples.pb.median;
  const peGap=(pe/peMedian-1)*100,pbGap=(pb/pbMedian-1)*100;
  return {close,pe,pb,peMedian,pbMedian,peGap,pbGap,
    label:c.cheap?"相对同行有折价":peGap>0&&pbGap>0?"两项均高于同行中位":
      peGap<=0&&pbGap<=0?"均不高于中位，折价有限":"两项估值信号不一致",
    stress:pe/.8};
}

export const dimensions=["估值","经营质量","盈利趋势","历史回撤","费用与跟踪","组合互补","今日可购"];
export const weights=[25,20,15,15,10,10,5];
export function assess(fund,data,companies,rows,day=today()){
  const code=fund.code, [key]=research[code];
  const m=usable(data,"markets",key,day),nav=usable(data,"funds",code,day);
  const pos=usable(data,"positions",code,day);
  const sample=companies.filter(c=>c.links.some(l=>l.code===code)&&c.qualityReady);
  const w=c=>c.links.find(l=>l.code===code).weight;
  const covered=sample.reduce((s,c)=>s+w(c),0);
  const fraction=test=>sample.length>=5&&covered>=20?sample.reduce((s,c)=>s+(test(c)?w(c):0),0)/covered:null;
  const mine=rows.find(r=>r.code===code&&r.group===fund.group&&!r.partial);
  const status=mine?availability(mine,day):"unknown";
  const same=rows.filter(r=>r.group===fund.group&&r.amount>0);
  const p=mine?.profile||{};
  const scores=[m?1-(m.peRank+m.pbRank)/200:null,fraction(c=>c.quality),fraction(c=>c.growth),
    valid(nav?.three?.drawdown)?Math.max(0,1+nav.three.drawdown/60):null,
    valid(p.annual)&&valid(p.error)?Math.max(0,1-(p.annual+p.error)/3):null,
    rows.some(r=>r.amount>0)?(same.length?0:1):null,status==="unknown"?null:status==="closed"?0:status==="capped"?0.5:1];
  const points=scores.map((r,i)=>r==null?null:Math.round(r*weights[i]*10)/10);
  const total=points.every(valid)?Math.round(points.reduce((a,b)=>a+b,0)*10)/10:null;
  return {fund,m,nav,pos,covered,sample,points,total,status,same,mine,
    watch:low(m)&&!!nav?.year,ready:low(m)&&total>=70&&status==="open"&&sample.some(c=>c.quality)};
}

// An allocation example, independent of the research score. No re-routing of blocked shares.
export const lanes=[
  ["中短债",["short","bank","medium"],25],
  ["长债",["long"],10],["标普500",["sp"],15],["纳指100",["nas"],8],
  ["国内宽基",["broad","large"],12],["红利",["dividend","lowvol"],8],
  ["创业板",["gem"],7],["恒生科技",["hktech"],5],["中证医疗",["medical"],3],["黄金",["gold"],7],
  ["其他债基",["pure","bonds"],0],["其他境内",["value","growth","domestic"],0]
];
export function nextDeposit(rows,budget,targets,day=today()){
  if(!Array.isArray(targets)||!Number.isSafeInteger(budget)||budget<=0||budget>1e10||targets.length!==lanes.length||
    targets.some(x=>!Number.isInteger(x)||x<0)||targets.reduce((a,b)=>a+b,0)!==100)return null;
  const total=sum(rows,"amount");
  const lines=lanes.map(([name,keys],i)=>{
    const funds=rows.filter(r=>keys.includes(r.group));
    const selected=funds.filter(r=>r.focus||r.route||r.guidePick);
    const row=selected.length===1?selected[0]:funds.length===1?funds[0]:null;
    const amount=sum(funds,"amount");
    return {name,amount,row,funds,gap:positiveGap(total+budget,targets[i],amount)};
  });
  const outside=total-sum(lines,"amount");
  const shares=apportion(outside?0:budget,lines.map(l=>l.gap));
  lines.forEach((l,i)=>{
    l.gap=Number(l.gap);
    l.share=shares[i];
    l.available=l.row?.code&&!l.row.partial?allowed(l.row,l.share,day):0;
  });
  return {lines,outside,held:budget-sum(lines,"available")};
}
