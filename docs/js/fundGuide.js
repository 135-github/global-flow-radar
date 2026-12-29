import {apportion,availability,groups,sum} from "./fundBook.js";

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
export function sleeve(row) {
  const category=groups[row.group][1];
  return category==="us"?row.group:category;
}
export function contribution(rows,choice,budget,day) {
  const profile=strategies[choice];
  if(!Number.isInteger(choice)||!profile||!Number.isInteger(budget)||budget<1||budget>1e8)return null;
  const total=sum(rows,"amount");
  const lines=sleeves.map((s,i)=>{
    const funds=rows.filter(r=>sleeve(r)===s.key);
    const row=funds.find(r=>r.guidePick);
    const value=sum(funds,"amount"),weight=profile.weights[i];
    const gap=BigInt(total+budget*100)*BigInt(weight)-BigInt(value)*100n;
    return {...s,weight,value,row,funds,gap:gap>0n?gap:0n};
  });
  const outside=total-sum(lines,"value");
  const shares=apportion(outside?0:budget,lines.map(l=>l.gap));
  for(const [i,line] of lines.entries()){
    const {row}=line;
    line.add=shares[i];
    line.status=row?availability(row,day):"unknown";
    line.today=line.status==="open"?shares[i]*100:line.status==="capped"?Math.min(shares[i]*100,row.limit):0;
    line.days=line.status==="capped"&&row.limit?Math.ceil(shares[i]*100/row.limit):null;
    delete line.gap;
  }
  return {lines,total,outside,held:budget*100-sum(lines,"today"),
    decline:lines.reduce((s,l)=>s+l.shock*l.weight,0)/100,
    current:outside||!total?null:lines.reduce((s,l)=>s+l.shock*l.value,0)/total};
}
