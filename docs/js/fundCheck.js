import {availability,groups,sum,today} from "./fundBook.js";
import {sleeve,sleeves,contribution} from "./fundGuide.js";
import {directoryStatus,fresh,universe,usable} from "./discovery.js";
import {classGroup,defensive,lookThrough,marketLevel,overlap} from "./compound.js";

// Only exact matching indices. An adjacent market, ETF price or NAV is not a valuation.
const indices={large:["hs300","000300"],gem:["cyb","399006"],medical:["zzyl","399989"],
  hktech:["hstech","HSTECH"],dividend:["zzhl","000922"],lowvol:["hl100","930955"]};
export function indexPosition(data,group,day=today()){
  const spec=indices[group];
  if(!spec)return null;
  const m=usable(data,"markets",spec[0],day);
  if(group==="lowvol"&&(!m||m.method!=="equal"||m.source!=="ETF.run"||m.samples<252||
     m.end!==m.day||![m.peMedian,m.pbMedian].every(x=>Number.isFinite(x)&&x>0)))return null;
  if(!m||m.code!==spec[1]||!fresh(m.end,day,10)||!(m.start<m.end&&m.end<=m.day&&m.day<=data.day))return null;
  return {...m,level:marketLevel(m)};
}

export function researchContext(latest,desk,stock,day=today()){
  const data=desk?.batch_id&&desk.batch_id===latest?.batch_id&&fresh(desk.day,day)?desk:null;
  const ok=data&&stock?.batch_id===data.batch_id&&stock.day===data.day&&
    stock.library?.period===data.period&&stock.financials_as_of===stock.day;
  const companies=ok?universe(stock,data,day):[];
  return {data,day,companies:new Map(companies.map(c=>[c.card.code,c]))};
}

export function reviewFund(fund,rows,context){
  const {data,companies,day}=context;
  const {group,code}=fund;
  const same=rows.filter(r=>r.group===group&&r.amount>0);
  const pos=classGroup(code)===group?lookThrough(data,code,day):null;
  const other=defensive(data,code,day);
  const market=indexPosition(data,group,day);
  const evidence=(pos?.stocks||[]).map(s=>({...s,company:companies.get(s.code)}));
  const assessed=evidence.filter(s=>s.company?.qualityReady);
  const quality=assessed.filter(s=>s.company.quality);
  const dividend=quality.filter(s=>s.company.dividend);
  const related=[];
  for(const row of rows){
    if(!pos||!row.amount||row.partial||row.code===code||classGroup(row.code)!==row.group)continue;
    const pair=overlap(pos,lookThrough(data,row.code,day));
    if(pair&&(pair.same||pair.weight>0))related.push({row,...pair});
  }
  related.sort((a,b)=>Number(b.same)-Number(a.same)||b.weight-a.weight);
  const info=data?.comparison?.info?.[code];
  const valid=info&&fresh(info.day,day,7)&&info.day<=data.day&&
    !data.errors?.some(e=>e.startsWith("comparison/"+code+"/"));
  return {same,sameAmount:sum(same,"amount"),pos,other,market,evidence,assessed,quality,dividend,
    related,channel:directoryStatus(data,code,day),nav:valid?info.day:null};
}

// Compare reported weights only within one reporting period, including cross-index overlaps.
export function alternatives(catalog,rows,context,source,stock){
  if(!source?.stocks.some(s=>s.code===stock))return [];
  const {data,day}=context;
  const result=[];
  for(const fund of catalog){
    if(fund.code===source.code||classGroup(fund.code)!==fund.group)continue;
    const path=lookThrough(data,fund.code,day);
    if(path?.day!==source.day)continue;
    const position=path.stocks.find(s=>s.code===stock);
    if(!position)continue;
    const row=rows.find(r=>r.code===fund.code);
    if(row&&(row.partial||row.group!==fund.group))continue;
    const flag=row?availability(row,day):"unknown";
    const open=flag==="open"||flag==="capped"&&row.limit>0&&row.limit>=(row.minimum||0);
    result.push({fund,flag,open,held:!!row?.amount,weight:position.weight,limit:row?.limit});
  }
  return result.sort((a,b)=>Number(b.open)-Number(a.open)||Number(b.held)-Number(a.held)||
    Number(a.flag==="closed")-Number(b.flag==="closed")||b.weight-a.weight);
}

export function checkPlan(book,guide,day=today(),paid){
  const plan=contribution(book.rows,guide.choice,guide.budget,day,paid);
  if(!plan)return null;
  const lines=plan.lines.map(l=>{
    const reason=plan.outside?"先核对分类":!l.add?"本次无需补":!l.row?"未选份额":
      !l.row.code||l.row.partial?"请补六位代码":l.status==="unknown"?"未填今日额度":
      l.status==="closed"?"暂停申购":l.exhausted?"额度已用完":!l.today&&l.row.minimum?"未达起购额":
      l.today<l.target?"超出限额":"已核额度";
    const drift=l.value+l.today-Number((BigInt(plan.targetBase)*BigInt(l.weight)+50n)/100n);
    return {...l,reason,drift,left:l.target-l.today};
  });
  return {...plan,lines,placed:sum(lines,"today")};
}

// Reuse the existing local guide. Saving an observation never edits amounts or transactions.
export function recordCheck(book,guide,fund,check,day=today()){
  if(check.day!==day)throw Error("已跨日，请重新核对今天的申购状态。");
  if(!checkPlan(book,guide,day))throw Error("请核对新增预算。");
  if(!/^\d{6}$/.test(fund.code)||fund.partial||!Object.hasOwn(groups,fund.group))
    throw Error("先在清单里补全代码和份额。");
  const row=book.rows.find(r=>r.code===fund.code);
  if(row&&(row.partial||row.group!==fund.group))throw Error("请先在清单中核对份额与投资方向。");
  const {status,limit,pick,minimum=row?.minimum,method=row?.method}=check;
  if(minimum!=null&&(!Number.isSafeInteger(minimum)||minimum<1||minimum>1e12))throw Error("请核对单笔起购金额。");
  if(method!=null&&!["buy","auto"].includes(method))throw Error("请核对购买方式。");
  if(!["open","capped","closed","unknown"].includes(status)||
     (status==="capped"&&(!Number.isSafeInteger(limit)||limit<=0||limit>1e12)))throw Error("请填写今日剩余额度。");
  const key=sleeve(fund);
  const canPick=sleeves.some(s=>s.key===key);
  if(pick&&!canPick)throw Error("此类资产不在五类方案内。");
  const next={...row,minimum,method,name:row?.name||fund.name,group:fund.group,code:fund.code,
    amount:row?.amount||0,weight:row?.weight||0,guidePick:canPick?!!pick:!!row?.guidePick,
    status,limit:status==="capped"?limit:null,checked:status==="unknown"?"":day};
  const rows=book.rows.map(r=>r===row?next:pick&&sleeve(r)===key&&r.guidePick?{...r,guidePick:false}:r);
  if(!row)rows.push(next);
  return {...book,rows,guide:{...guide}};
}
