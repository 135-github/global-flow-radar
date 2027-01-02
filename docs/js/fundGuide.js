import {gapShares} from "./fundMath.js";
import {allowed,availability,groups,sum} from "./fundBook.js";

// Weights are in whole percent. Budgets are in whole yuan, balances in fen.
export const strategies=[
  {title:"偏防守",weights:[65,15,10,0,10],note:"债券为主，仍会受利率和股市影响。短期必需的钱先单独留出。"},
  {title:"均衡",weights:[45,25,15,5,10],note:"以国内宽基、标普和债券为主，少量纳指与黄金。"},
  {title:"偏增长",weights:[25,35,20,10,10],note:"权益合计 65%，需要能承受较长时间的下跌。"}
];
export const sleeves=[
  {key:"bond",label:"债券",shock:-3},
  {key:"cn",label:"境内权益",shock:-30},
  {key:"sp",label:"标普500",shock:-30},
  {key:"nas",label:"纳指100",shock:-40},
  {key:"gold",label:"黄金",shock:-10}
];
// These templates have no HK target. Keep existing HK holdings in the
// portfolio and stress test, without creating a sixth purchase route.
export const hkRisk={key:"hk",label:"港股",shock:-30};
export function sleeve(row) {
  const category=groups[row.group][1];
  return category==="us"?row.group:category;
}
export function riskSleeves(rows){
  return rows.some(r=>r.amount>0&&sleeve(r)===hkRisk.key)?[...sleeves,hkRisk]:sleeves;
}
export function contribution(rows,choice,budget,day,paid=sleeves.map(()=>0)) {
  const profile=strategies[choice];
  if(!Number.isInteger(choice)||!profile||!Number.isInteger(budget)||budget<1||budget>1e8)return null;
  if(!Array.isArray(paid)||paid.length!==sleeves.length||
    !paid.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=budget*100))return null;
  const spent=paid.reduce((a,b)=>a+b,0),remaining=budget*100-spent;
  if(remaining<0)return null;
  const total=sum(rows,"amount")+spent;
  const lines=sleeves.map((s,i)=>{
    const funds=rows.filter(r=>sleeve(r)===s.key);
    const row=funds.find(r=>r.guidePick);
    const value=sum(funds,"amount")+paid[i],weight=profile.weights[i];
    return {...s,weight,value,row,funds};
  });
  const retained=sum(rows.filter(r=>sleeve(r)===hkRisk.key),"amount");
  const base=sum(lines,"value"),outside=total-base-retained;
  const targetBase=base+remaining;
  // Keep the original whole-yuan plan. A partial order may leave only cents.
  const unit=spent?1:100;
  const shares=gapShares(base,outside?0:remaining,profile.weights,lines.map(l=>l.value),100,unit);
  for(const [i,line] of lines.entries()){
    const {row}=line;
    line.target=shares[i];
    line.add=line.target/100;
    line.status=row?availability(row,day):"unknown";
    const cap=line.status==="capped"?Math.max(0,row.limit-paid[i]):null;
    line.today=allowed(cap===null?row:{...row,limit:cap},line.target,day);
    line.days=cap&&line.today?Math.ceil(line.target/cap):null;
    line.exhausted=cap===0;
  }
  const templateShock=lines.reduce((s,l)=>s+l.shock*l.weight,0)/100;
  const keptShock=retained*hkRisk.shock;
  return {lines,total,base,targetBase,retained,outside,spent,remaining,held:remaining-sum(lines,"today"),
    decline:retained&&!outside?(targetBase*templateShock+keptShock)/(total+remaining):templateShock,
    current:outside||!total?null:lines.reduce((s,l)=>s+l.shock*l.value,keptShock)/total};
}
