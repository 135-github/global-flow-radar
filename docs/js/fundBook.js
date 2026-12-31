// This module is independent of all quote, watchlist and cloud code.
// Money is stored in fen. A row is a holding or candidate, not an exchange ticker.
export const buckets = {
  cn:"境内权益", us:"美股 QDII", bond:"债券", gold:"黄金", cash:"现金管理", other:"其他", hk:"港股"
};
export const groups = {
  large:["沪深300","cn"], broad:["中证A500","cn"], dividend:["中证红利","cn"],
  lowvol:["红利低波100","cn"], value:["价值100","cn"], growth:["成长100","cn"],
  gem:["创业板","cn"], domestic:["其他境内权益","cn"],
  medical:["中证医疗","cn"], hktech:["恒生科技","hk"],
  sp:["标普500","us"], nas:["纳斯达克100","us"], overseas:["其他美股","us"],
  short:["1–3年政策性金融债","bond"], bank:["1–3年国开债","bond"],
  medium:["3–5年国开债","bond"], long:["7–10年国开债","bond"], pure:["纯债","bond"],
  bonds:["其他债券","bond"], gold:["黄金","gold"], cash:["现金管理","cash"], other:["待分类","other"]
};
export const indexed=["large","broad","dividend","lowvol","sp","nas","gem","value","growth","medical","hktech"];
export const states = {unknown:"待核对", open:"可申购", capped:"限额", closed:"暂停申购"};
export const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10);
export function availability(row, day=today()) {
  if(row.partial||!/^\d{6}$/.test(row.code))return "unknown";
  return row.checked===day && Object.hasOwn(states,row.status) ? row.status : "unknown";
}
export const emptyBook = () => ({version:1,rows:[],budget:0});
const money = n => Number.isSafeInteger(n) && n>=0 && n<=1e12;
const dayOK = s => typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
const fieldLimits={annual:100,buy:100,sell:100,term:600,error:100,scale:1e7};
function readProfile(obj) {
  const profile={};
  for(const [k,max] of Object.entries(fieldLimits)) {
    const n=obj?.[k];
    if(n==null)continue;
    if(!Number.isFinite(n)||n<0||n>max||(k==="term"&&(!Number.isInteger(n)||n===0)))
      throw Error("请核对费率、持有期、跟踪误差和规模。");
    profile[k]=n;
  }
  return profile;
}

export const kinds={value:"总市值",in:"追加投入",out:"取出资金",dividend:"分红转出"};
function readEvents(events) {
  if(!Array.isArray(events)||events.length>3000)throw Error("最多保存 3000 条复利记录。");
  const dates=new Set();
  const list=events.map(e=>{
    if(!dayOK(e?.date)||e.date<"1900-01-01"||e.date>today()||typeof e.kind!=="string"||
       !Object.hasOwn(kinds,e.kind)||!money(e.amount)||(e.kind!=="value"&&!e.amount))
      throw Error("请检查记录日期和金额，现金流必须大于零。");
    if(e.kind==="value") {
      if(dates.has(e.date)) throw Error("同一天只记一次日终市值。请先删除错误记录。");
      dates.add(e.date);
    }
    return {date:e.date,kind:e.kind,amount:e.amount};
  }).sort((a,b)=>a.date.localeCompare(b.date));
  if(list.length&&(list[0].kind!=="value"||list[1]?.date===list[0].date))
    throw Error("先记录期初日终市值，资金进出从次日开始记。");
  return list;
}
export function readBook(raw) {
  const x=JSON.parse(raw);
  if (x?.version!==1 || !Array.isArray(x.rows) || x.rows.length>200 || !money(x.budget))
    throw Error("请选择有效的基金清单，最多 200 条。");
  const guidePicks=new Set(), codes=new Set(), focused=new Set(), routed=new Set();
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
    const bucket=groups[r.group][1];
    if((r.focus===true&&focused.has(r.group))||(r.route===true&&routed.has(bucket)))
      throw Error("同一指数只能重点跟踪一只，每类资产只能选一个补差入口。");
    if(r.focus===true)focused.add(r.group);
    if(r.route===true)routed.add(bucket);
    if(r.guidePick===true) {
      const key=bucket==="us"?r.group:bucket;
      if(guidePicks.has(key))throw Error("每个方向只能设置一个新增入口。");
      guidePicks.add(key);
    }
    return {guidePick:r.guidePick===true,focus:r.focus===true&&indexed.includes(r.group)&&r.amount>0,route:r.route===true,
      profile:readProfile(r.profile),name:r.name.trim(),code:r.code,group:r.group,amount:r.amount,gain:r.gain??null,
      yesterday:r.yesterday??null,weight:r.weight,status:r.status,checked:r.checked||"",
      limit:r.status==="capped"?r.limit:null,regular:r.regular===true,partial:r.partial===true};
  });
  const next={version:1,rows,budget:x.budget,events:readEvents(x.events??[])};
  if(x.journal!=null){
    if(!Array.isArray(x.journal)||x.journal.length>150)throw Error("最多保留 150 条观察记录，请先备份。");
    const keys=new Set();
    next.journal=x.journal.map(r=>{
      const key=r?.date+"-"+r?.code;
      const note=s=>typeof s==="string"&&s.trim()&&s.length<=160;
      const ratio=n=>n===null||Number.isFinite(n)&&n>=0&&n<=100;
      if(!dayOK(r?.date)||r.date>today()||keys.has(key)||typeof r.code!=="string"||!/^\d{6}$/.test(r.code)||
        !note(r.name)||!note(r.reason)||!note(r.risk)||!note(r.batch)||
        ![0,1,2].includes(r.choice)||!money(r.budget)||!r.budget||r.budget>1e8||
        !ratio(r.pe)||!ratio(r.pb)||!money(r.placed)||r.placed>r.budget*100||
        !Object.hasOwn(states,r.status)||typeof r.status!=="string"||
        (r.asOf!==null&&(!dayOK(r.asOf)||r.asOf>r.date)))
        throw Error("单只基金每天只记一次，请检查观察记录、日期和预算。");
      keys.add(key);
      const {date,code,name,reason,risk,batch,choice,budget,pe,pb,placed,status,asOf}=r;
      return {date,code,name,reason,risk,batch,choice,budget,pe,pb,placed,status,asOf};
    });
  }
  if(x.guide!=null) {
    const {choice,budget}=x.guide;
    if(![0,1,2].includes(choice)||!Number.isInteger(budget)||budget<1||budget>1e8)
      throw Error("请检查每百元方案的档位和预算。");
    next.guide={choice,budget};
  }
  if(x.targets!=null) {
    const targets=Object.fromEntries(Object.keys(buckets).map(k=>[k,x.targets[k]??0]));
    if(!money(x.topup)||!x.topup||Object.values(targets).some(n=>!money(n))||
       Object.values(targets).reduce((s,n)=>s+n,0)!==10000) throw Error("请检查新增预算和目标比例。");
    Object.assign(next,{targets,topup:x.topup});
  }
  const snap=x.snapshot;
  if (snap && [snap.gain,snap.yesterday,snap.lifetime].every(n=>Number.isSafeInteger(n) && Math.abs(n)<=1e12) &&
      money(snap.total) && money(snap.pending)) next.snapshot={total:snap.total,gain:snap.gain,
        yesterday:snap.yesterday,lifetime:snap.lifetime,pending:snap.pending,...(snap.pendingKnown===false?{pendingKnown:false}:{})};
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
    .filter(([g,items])=>items.length>1 && indexed.includes(g))
    .map(([key,items])=>({key,items,amount:sum(items,"amount")})).sort((a,b)=>b.amount-a.amount);
  const total=sum(held,"amount");
  const complete=k=>held.length && held.every(r=>r[k]!=null) ? sum(held,k) : null;
  return {total,held,byBucket,overlap,gain:complete("gain"),yesterday:complete("yesterday")};
}

export function apportion(total,weights) {
  const scaled=weights.map(n=>BigInt(n));
  const denom=scaled.reduce((s,n)=>s+n,0n);
  if(!denom)return weights.map(()=>0);
  const numerators=scaled.map(w=>w*BigInt(total));
  const shares=numerators.map(n=>Number(n/denom));
  let left=total-shares.reduce((s,n)=>s+n,0);
  const order=numerators.map((n,i)=>({i,rest:n%denom})).sort((a,b)=>Number(b.rest-a.rest));
  for(let j=0;j<left;j++)shares[order[j].i]++;
  return shares;
}
export function allowed(row,target,day=today()) {
  if(!row)return 0;
  const flag=availability(row,day);
  return flag==="open"?target:flag==="capped"?Math.min(target,row.limit):0;
}
// Apportion to the cent by largest remainder, then apply the single-day limit.
// A blocked share stays unallocated. It is never redistributed without consent.
export function splitBudget(rows,budget,day=today()) {
  const picks=rows.filter(r=>r.weight>0);
  if (!money(budget) || !budget || sum(picks,"weight")!==10000) return null;
  const shares=apportion(budget,picks.map(r=>r.weight));
  const lines=picks.map((row,i)=>({row,target:shares[i],available:allowed(row,shares[i],day)}));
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
