// Nominal debt identity. Flows are percentages of current GDP, interest on opening debt.
export const baseCase = {debt:100, growth:2, inflation:2.5, rate:3.5, tax:17, spend:20, years:10};
export function simulate(p) {
  const growth = (1 + p.growth / 100) * (1 + p.inflation / 100);
  if (!(growth > 0) || ![5,10,20].includes(p.years) || !Object.values(p).every(Number.isFinite)) {
    throw new RangeError("Invalid scenario");
  }
  const start = Math.max(0,p.debt);
  const primary = p.spend - p.tax;
  const path = [start], costs = [];
  for (let i = 1; i <= p.years; i++) {
    const carry = path[i-1] / growth;
    const interest = carry * p.rate / 100;
    costs.push(interest);
    path.push(Math.max(0, carry + interest + primary));
  }
  return {path, costs, primary, nominal:100*(growth-1), gap:primary + start*((1+p.rate/100)/growth-1)};
}

export const assetNames = {SPY:"美国大盘", QQQ:"纳指 100", GLD:"黄金", COPX:"铜矿股", BRENT:"布伦特原油", SHY:"短期美债", IEF:"中期美债", TLT:"长期美债"};
export function performance(samples, regime) {
  const chosen = samples.filter(r=>!regime || r.regime===regime);
  return Object.keys(assetNames).map(key=>{
    const v=chosen.map(r=>r.outcomes[key]).filter(Number.isFinite).sort((a,b)=>a-b);
    const n=v.length;
    return {key, n, average:n?v.reduce((a,b)=>a+b,0)/n:null, positive:n?v.filter(x=>x>0).length*100/n:null,
      median:n?(v[Math.floor(n/2)]+v[Math.floor((n-1)/2)])/2:null, low:v[0]};
  }).sort((a,b)=>(b.average??-Infinity)-(a.average??-Infinity));
}

const monthId = s=>Number(s.slice(0,4))*12+Number(s.slice(5,7));
export function windowFlow(rows, end, periods) {
  const slice = rows.filter(r=>r[0]<=end).slice(-periods);
  if (slice.length!==periods || slice.at(-1)[0]!==end ||
      slice.some((r,i)=>monthId(r[0])!==monthId(end)-periods+1+i)) return [];
  return slice[0].map((_,i)=>{
    if (i===0 || i===3 || i===8) return slice.at(-1)[i];
    return slice.every(r=>Number.isFinite(r[i])) ? slice.reduce((sum,r)=>sum+r[i],0) : null;
  });
}

export function growth(rows, months=12) {
  const last=rows.at(-1);
  const past=last && rows.find(x=>monthId(x[0])===monthId(last[0])-months);
  return past && past[1]>0 && Number.isFinite(last[1]) ? (last[1]/past[1]-1)*100 : null;
}

export function indexSeries(rows, months) {
  const tail=rows.slice(-months);
  if (!tail.length || tail[0][1]<=0) return [];
  return tail.map(([d,v])=>[d.slice(0,7),100*v/tail[0][1]]);
}
