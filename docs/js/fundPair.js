// The start NAV is the baseline. Its own change belongs to the preceding day.
const stamp=d=>typeof d==="string"&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&
  new Date(d).toISOString().slice(0,10)===d?Date.parse(d)/86400000:NaN;

export function inspectPath(path,dates,stats){
  if(!stats||!Array.isArray(path)||!Array.isArray(dates)||dates.length<2||
     dates.length!==stats.curve?.length||!Number.isFinite(stats.drawdown)||!Number.isFinite(stats.total))return null;
  const start=dates[0],end=dates.at(-1);
  let value=100,peak=100,peakDate=start,previous,checkpoint=0,deepest=null;
  const points=[];
  // Legacy snapshots sometimes trim only the anchor, but still publish its
  // indexed value (100) and the very next calendar day's actual NAV change.
  if(stamp(path[0]?.[0])===stamp(start)+1&&stats.curve[0]===100){
    previous=stamp(start);
    checkpoint=1;
    points.push({date:start,t:previous,growth:0,depth:0});
  }
  for(const pair of path){
    if(!Array.isArray(pair))return null;
    const [date,delta]=pair;
    if(date<start||date>end)continue;
    const t=stamp(date);
    if(!Number.isFinite(t)||!Number.isFinite(delta)||Math.abs(delta)>.6||
       (points.length? t<=previous||t-previous>15 :date!==start))return null;
    if(points.length)value*=1+delta;
    if(!Number.isFinite(value)||value<=0)return null;
    previous=t;
    if(date===dates[checkpoint]){
      if(!Number.isFinite(stats.curve[checkpoint])||Math.abs(value-stats.curve[checkpoint++])>.011)return null;
    }
    if(value>=peak-1e-9){
      peak=Math.max(value,peak);
      peakDate=date;
      if(deepest&&!deepest.recovered){
        deepest.recovered=date;
        deepest.days=t-stamp(deepest.low);
      }
    }
    const depth=Math.min(0,100*(value/peak-1));
    if(depth<(deepest?.depth||0)-1e-9)deepest={depth,peak:peakDate,low:date,recovered:null,days:null};
    points.push({date,t,growth:value-100,depth});
  }
  if(checkpoint!==dates.length||points.length<(previous-stamp(start))*.48||
     Math.abs(value-100-stats.total)>.011||Math.abs((deepest?.depth||0)-stats.drawdown)>.011)return null;
  return {points,deepest};
}

// Use the last aligned observation per calendar month. Do not interpolate dates.
export function rollingYear(dates,curve){
  if(!Array.isArray(dates)||!Array.isArray(curve)||dates.length!==curve.length)return null;
  const months=new Map();
  for(let i=0;i<dates.length;i++){
    const d=dates[i];
    if(!Number.isFinite(stamp(d))||i&&d<=dates[i-1]||!Number.isFinite(curve[i])||curve[i]<=0)return null;
    months.set(Number(d.slice(0,4))*12+Number(d.slice(5,7)),i);
  }
  const returns=[];
  for(const [m,i] of months){
    const j=months.get(m-12);
    if(j!==undefined&&Math.abs(stamp(dates[i])-stamp(dates[j])-365)<=11)
      returns.push((curve[i]/curve[j]-1)*100);
  }
  return returns.length?{count:returns.length,low:Math.min(...returns),high:Math.max(...returns),
    positive:returns.filter(v=>v>0).length}:null;
}

export function commonDays(paths){
  const [first,second]=paths.filter(Boolean);
  if(!first)return [];
  if(!second)return first.points.map(p=>[p]);
  const byDay=new Map(second.points.map(p=>[p.date,p]));
  return first.points.filter(p=>byDay.has(p.date)).map(p=>[p,byDay.get(p.date)]);
}
