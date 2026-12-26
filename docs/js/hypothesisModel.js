import {assetNames} from "./wealthModel.js";

export function shiftMonth(iso, delta) {
  const n = Number(iso.slice(0,4))*12 + Number(iso.slice(5,7))-1 + delta;
  return Math.floor(n/12)+"-"+String(n%12+1).padStart(2,"0");
}

export function totalScore(items) {
  return items.reduce((sum,{score:s})=>({
    passed:sum.passed+s.passed, rounds:sum.rounds+s.rounds.length, observations:sum.observations+s.total
  }),{passed:0,rounds:0,observations:0});
}

export function personalRule(data, today) {
  const {asset, side, title} = data;
  const months = Number(data.months), target = Number(data.target);
  if (!Object.hasOwn(assetNames,asset) || !["up","down"].includes(side) ||
      ![1,3,6,12].includes(months) || !String(data.target??"").trim() ||
      !Number.isFinite(target) || target<0 || target>100 || !title?.trim() || title.length>64) {
    throw Error("请填写判断，并在 0 至 100 之间设定涨跌幅。");
  }
  const start = shiftMonth(today,1);
  return {asset,side,title:title.trim(),months,target,created:today,start,end:shiftMonth(start,months)};
}

export function results(rule, book) {
  const quotes=book.prices[rule.asset];
  const base=quotes[rule.start], final=quotes[rule.end];
  const series=[];
  if (!base) return {state:"等待起点",series};
  for (let i=1;i<=rule.months;i++) {
    const month=shiftMonth(rule.start,i);
    const row=quotes[month];
    if(row)series.push({month,close:row.close,change:(row.close/base.close-1)*100,date:row.date});
  }
  if(!final)return {state:"观察中",base,series};
  const change=series.at(-1).change;
  const hit=(rule.side==="up"?change:-change)+1e-10>=rule.target;
  return {state:hit?"通过":"失效",base,series,hit};
}

function restoreRule(raw, today) {
  if (!raw || typeof raw.created!=="string" || !/^\d{4}-\d\d-\d\d$/.test(raw.created) ||
      raw.created<"2026-12-26" || raw.created>today || !Number.isFinite(Date.parse(raw.created)) ||
      new Date(raw.created).toISOString().slice(0,10)!==raw.created ||
      typeof raw.title!=="string" || typeof raw.asset!=="string" ||
      !Number.isFinite(raw.months) || !Number.isFinite(raw.target)) throw Error("备份中存在无效日期或字段。");
  const r=personalRule(raw,raw.created);
  if (raw.start!==r.start || raw.end!==r.end) throw Error("备份中的起止月份与登记规则不一致。");
  return r;
}

// Only import the original rules. Recalculate every outcome from this site's verified prices.
export function mergeBackup(existing, exported, today) {
  if (exported?.mode!=="mine" || !Array.isArray(exported.payload))
    throw Error("请选择从「我的判断」导出的 JSON 文件。");
  const rules=exported.payload.map(raw=>restoreRule(raw,today));
  const identity=r=>JSON.stringify([r.created,r.title,r.asset,r.side,r.target,r.months]);
  const known=new Set(existing.map(identity)), add=[];
  for(const r of rules){
    const id=identity(r);
    if(known.has(id))continue;
    known.add(id);
    add.push(r);
  }
  return {rows:[...existing,...add],added:add.length,duplicates:rules.length-add.length};
}
