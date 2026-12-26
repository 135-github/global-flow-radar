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
