import {availability,today,sum} from "./fundBook.js";
import {checkPlan} from "./fundCheck.js";
import {hkRisk} from "./fundGuide.js";
import {fresh} from "./discovery.js";

const dayMs=86400000;
const valid=d=>typeof d==="string"&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const gap=(a,b)=>(Date.parse(b)-Date.parse(a))/dayMs;

// Compare equal monthly purchases at the last common observation of each
// completed sample month. The terminal observation values the result only.
export function replay(dates,curve,budget){
  if(!Array.isArray(dates)||!Array.isArray(curve)||dates.length!==curve.length||dates.length<2||
    !Number.isSafeInteger(budget)||budget<=0||budget>1e8)return null;
  let units=0,count=0;
  for(let i=0;i<dates.length;i++){
    const d=dates[i];
    if(!valid(d)||!Number.isFinite(curve[i])||curve[i]<=0||
      i&&(d<=dates[i-1]||gap(dates[i-1],d)>45))return null;
    if(i+1<dates.length&&d.slice(0,7)!==dates[i+1].slice(0,7)){
      count++;
      units+=budget*100/curve[i];
    }
  }
  if(!count)return null;
  const paid=count*budget*100, end=Math.round(units*curve.at(-1));
  if(!Number.isSafeInteger(end))return null;
  return {paid,end,profit:end-paid,count};
}

export function stressPlan(plan,shocks){
  if(!plan||plan.outside||!Array.isArray(shocks)||
     (plan.lines.length!==shocks.length&&!(plan.retained&&shocks.length===plan.lines.length+1))||
     !shocks.every(x=>Number.isFinite(x)&&x>=-100&&x<=100))return null;
  const retainedChange=(plan.retained||0)*(shocks[plan.lines.length]??hkRisk.shock)/100;
  const risk=(l,i)=>l.value*shocks[i]/100;
  const now=plan.lines.reduce((n,l,i)=>n+risk(l,i),retainedChange);
  const change=plan.lines.reduce((n,l,i)=>n+l.today*shocks[i]/100,0);
  return {now:Math.round(now),after:Math.round(now+change),total:plan.total+plan.held+sum(plan.lines,"today")};
}

export function observe(book,fund,guide,context,market,reason,risk,day=today(),peer=null){
  if(peer&&(peer.group!==fund.group||peer.code===fund.code||!/^\d{6}$/.test(peer.code)))
    throw Error("请选择同方向的另一只基金作为对照。");
  if(day!==context.day)throw Error("日期已变，请重新打开后核对额度。");
  if(!reason.trim()||!risk.trim())throw Error("请写下观察理由和改变看法的条件。");
  const journal=book.journal||[];
  if(journal.some(r=>r.date===day&&r.code===fund.code))throw Error("今天已记录这只基金，可以到复盘查看。");
  const row=book.rows.find(r=>r.code===fund.code&&r.group===fund.group);
  const plan=checkPlan(book,guide,day);
  if(!plan)throw Error("请检查试算金额。");
  const item={...(peer?{benchmark:peer.code}:{}),date:day,code:fund.code,name:fund.name,reason:reason.trim(),risk:risk.trim(),
    batch:context.data?.batch_id||"未取得同批数据",choice:guide.choice,budget:guide.budget,
    placed:plan.placed,status:row?availability(row,day):"unknown",
    pe:market?.peRank??null,pb:market?.pbRank??null,asOf:market?.end??null};
  return {...book,journal:[...journal,item]};
}

function due(date,n){
  const d=new Date(date);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n+1,0));
  last.setUTCDate(Math.min(last.getUTCDate(),d.getUTCDate()));
  return last.toISOString().slice(0,10);
}

// First published close strictly after the note, then the first close on
// or after the anniversary. Never cross an unexplained absence of quotes.
export function checkpoints(note,data,day=today()){
  const code=note.code,block=data?.comparison,path=block?.daily?.[code];
  const end=block?.info?.[code]?.day;
  const reliable=fresh(data?.day,day)&&fresh(end,day,7)&&end<=data.day&&
    !data.errors?.some(e=>e.startsWith("comparison/"+code+"/"))&&
    Array.isArray(path)&&path.length>0&&path.at(-1)?.[0]===end&&
    path.every((r,i)=>Array.isArray(r)&&valid(r[0])&&(!i||r[0]>path[i-1][0])&&
      Number.isFinite(r[1])&&Math.abs(r[1])<=.6);
  const start=reliable?path.findIndex(([d])=>d>note.date):-1;
  return [1,3,6,12].map(months=>{
    const date=due(note.date,months),item={months,date};
    if(date>day)return {...item,state:"未到期"};
    if(start<0||gap(note.date,path[start][0])>15||path[0][0]>note.date)return {...item,state:"缺起点"};
    const stop=path.findIndex(([d])=>d>=date);
    if(stop<=start||gap(date,path[stop][0])>15)return {...item,state:"等净值"};
    let value=1;
    for(let i=start+1;i<=stop;i++){
      if(gap(path[i-1][0],path[i][0])>15)return {...item,state:"数据断档"};
      value*=1+path[i][1];
    }
    return {...item,state:"已到期",first:path[start][0],last:path[stop][0],change:100*(value-1)};
  });
}

// Compare only identical published intervals. Never move a start to create a match.
export function reviewPeriods(note,data,day=today()){
  const periods=checkpoints(note,data,day);
  if(!note.benchmark)return periods;
  const peer=checkpoints({...note,code:note.benchmark},data,day);
  return periods.map((m,i)=>{
    const p=peer[i];
    if(m.change==null||p.change==null)return {...m,comparison:m.change==null?m.state:p.state};
    if(m.first!==p.first||m.last!==p.last)return {...m,comparison:"起止日不同，暂不比较"};
    return {...m,peer:p.change,spread:m.change-p.change};
  });
}

// Only money left after a dated expense may enter the long-horizon scenarios.
export function longBudget(total,reserved){
  if(!Number.isSafeInteger(total)||total<1||total>1e8||
     !Number.isSafeInteger(reserved)||reserved<0||reserved>total)return null;
  return total-reserved;
}
