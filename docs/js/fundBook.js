// This module is independent of all quote, watchlist and cloud code.
// Money is stored in fen. A row is a holding or candidate, not an exchange ticker.
export const buckets = {
  cn:"境内权益", us:"美股 QDII", bond:"债券", gold:"黄金", cash:"现金管理", other:"其他"
};
export const groups = {
  large:["沪深300","cn"], broad:["中证A500","cn"], dividend:["中证红利","cn"],
  lowvol:["红利低波100","cn"], value:["价值100","cn"], growth:["成长100","cn"],
  gem:["创业板","cn"], domestic:["其他境内权益","cn"],
  sp:["标普500","us"], nas:["纳斯达克100","us"], overseas:["其他美股","us"],
  short:["1–3年政策性金融债","bond"], bank:["1–3年国开债","bond"],
  medium:["3–5年国开债","bond"], long:["7–10年国开债","bond"], pure:["纯债","bond"],
  bonds:["其他债券","bond"], gold:["黄金","gold"], cash:["现金管理","cash"], other:["待分类","other"]
};
export const states = {unknown:"待核对", open:"可申购", capped:"限额", closed:"暂停申购"};
export const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export function availability(row, day=today()) {
  return row.checked===day && Object.hasOwn(states,row.status) ? row.status : "unknown";
}
export const emptyBook = () => ({version:1,rows:[],budget:0});
const money = n => Number.isSafeInteger(n) && n>=0 && n<=1e12;
const dayOK = s => typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
export function readBook(raw) {
  const x=JSON.parse(raw);
  if (x?.version!==1 || !Array.isArray(x.rows) || x.rows.length>200 || !money(x.budget))
    throw Error("请选择有效的基金清单，最多 200 条。");
  const codes=new Set();
  const rows=x.rows.map((r,i)=>{
    if (!r || typeof r.name!=="string" || !r.name.trim() || r.name.length>80 ||
        typeof r.code!=="string" || !/^(?:\d{6})?$/.test(r.code) ||
        !Object.hasOwn(groups,r.group) || !Object.hasOwn(states,r.status) ||
        typeof r.group!=="string" || typeof r.status!=="string" ||
        !money(r.amount) || !money(r.weight) || r.weight>10000 ||
        [r.gain,r.yesterday].some(n=>n!=null && (!Number.isSafeInteger(n) || Math.abs(n)>1e12)) ||
        (r.checked && (!dayOK(r.checked)||r.checked>today())) ||
        (r.status!=="unknown" && !r.checked) ||
        (r.limit!=null && !money(r.limit)) ||
        (r.status==="capped" && !r.limit)) throw Error(`第 ${i+1} 条的名称、金额或申购资料有误。`);
    if (r.code && codes.has(r.code)) throw Error("该代码已在清单中，请直接编辑。");
    if (r.code) codes.add(r.code);
    return {name:r.name.trim(),code:r.code,group:r.group,amount:r.amount,gain:r.gain??null,
      yesterday:r.yesterday??null,weight:r.weight,status:r.status,checked:r.checked||"",
      limit:r.status==="capped"?r.limit:null,regular:r.regular===true,partial:r.partial===true};
  });
  const next={version:1,rows,budget:x.budget};
  const snap=x.snapshot;
  if (snap && [snap.gain,snap.yesterday,snap.lifetime].every(n=>Number.isSafeInteger(n) && Math.abs(n)<=1e12) &&
      money(snap.total) && money(snap.pending)) next.snapshot={total:snap.total,gain:snap.gain,
        yesterday:snap.yesterday,lifetime:snap.lifetime,pending:snap.pending};
  return next;
}
export const sum=(rows,key)=>rows.reduce((s,r)=>s+r[key],0);
export function summary(rows) {
  const held=rows.filter(r=>r.amount>0);
  const byBucket={}, byIndex={};
  for (const r of held) {
    const bucket=groups[r.group][1];
    byBucket[bucket]=(byBucket[bucket]||0)+r.amount;
    (byIndex[r.group]??=[]).push(r);
  }
  const overlap=Object.entries(byIndex)
    .filter(([g,items])=>items.length>1 && ["large","broad","dividend","lowvol","sp","nas","gem"].includes(g))
    .map(([key,items])=>({key,items,amount:sum(items,"amount")})).sort((a,b)=>b.amount-a.amount);
  const total=sum(held,"amount");
  const complete=k=>held.length && held.every(r=>r[k]!=null) ? sum(held,k) : null;
  return {total,held,byBucket,overlap,gain:complete("gain"),yesterday:complete("yesterday")};
}

// Apportion to the cent by largest remainder, then apply the single-day limit.
// A blocked share stays unallocated. It is never redistributed without consent.
export function splitBudget(rows,budget,day=today()) {
  const picks=rows.filter(r=>r.weight>0);
  if (!money(budget) || !budget || sum(picks,"weight")!==10000) return null;
  const lines=picks.map(r=>{
    const n=BigInt(budget)*BigInt(r.weight);
    return {row:r,target:Number(n/10000n),rest:Number(n%10000n)};
  });
  const left=budget-sum(lines,"target");
  [...lines].sort((a,b)=>b.rest-a.rest).slice(0,left).forEach(l=>l.target++);
  for (const l of lines) {
    const flag=availability(l.row,day);
    l.available=flag==="open"?l.target:flag==="capped"?Math.min(l.target,l.row.limit):0;
  }
  return {lines,heldBack:budget-sum(lines,"available")};
}
export function simulate(start,monthly,years,rate) {
  if (!money(start)||!money(monthly)||!Number.isInteger(years)||years<1||years>50||
      !Number.isFinite(rate)||rate< -90||rate>30) return null;
  const factor=(1+rate/100)**(1/12);
  let balance=start;
  for(let i=0;i<years*12;i++) balance=balance*factor+monthly;
  if (!Number.isSafeInteger(Math.round(balance))) return null;
  return {principal:start+monthly*years*12,balance:Math.round(balance)};
}

// A reference is neither a fund NAV nor a prediction. Check dates and
// independent fields before presenting an imported daily move.
export function reference(latest,id,day=today()) {
  const curve=id==="2Y"||id==="10Y";
  const row=curve?latest?.bonds?.cn_curve?.find(x=>x.tenor===id):latest?.global_markets?.find(x=>x.id===id);
  if (!row || row.anomaly || latest.meta?.is_demo_seed || !dayOK(row.as_of) || row.as_of>day ||
      (Date.parse(day)-Date.parse(row.as_of))>4*86400000 ||
      (row.expected_close && row.as_of!==row.expected_close)) return null;
  if (curve) {
    if(!Number.isFinite(row.yield)||!Number.isFinite(row.change_bp))return null;
    return {date:row.as_of,value:row.yield,move:row.change_bp,source:latest.meta?.sources?.bonds?.name||"国债曲线快照"};
  }
  if (![row.price,row.prev_close].every(n=>Number.isFinite(n)&&n>0) || !Number.isFinite(row.change_pct) ||
      Math.abs((row.price/row.prev_close-1)*100-row.change_pct)>.05) return null;
  return {date:row.as_of,value:row.price,move:row.change_pct,source:row.data_source||"行情快照"};
}
