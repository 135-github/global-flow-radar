// Public research universe. Share codes must match the dated collector registry.
export const families=[
  ["large","cn","华夏沪深300ETF联接","000051","005658","510330",0.15,0.05,0.3],
  ["large","cn","华泰柏瑞沪深300ETF联接","460300","006131","510300",0.15,0.05,0.25],
  ["large","cn","嘉实沪深300ETF联接(LOF)","160706","160724","159919",0.15,0.05,0.4],
  ["broad","cn","华夏中证A500ETF联接","022430","022431","512050",0.15,0.05,0.3],
  ["lowvol","cn","博时中证红利低波动100ETF联接","021550","021551","159307",0.15,0.05,0.2],
  ["value","cn","易方达价值100ETF联接","025497","","159263",0.15,0.05,0.0],
  ["growth","cn","易方达国证成长100ETF联接","027858","","159259",0.15,0.05,0.0],
  ["sp","us","摩根标普500指数(QDII)人民币","017641","019305","",0.5,0.15,0.2],
  ["sp","us","博时标普500ETF联接(QDII)人民币","050025","006075","513500",0.6,0.2,0.2],
  ["nas","us","广发纳斯达克100ETF联接(QDII)人民币","270042","006479","159941",0.8,0.2,0.2],
  ["nas","us","大成纳斯达克100ETF联接(QDII)","000834","008971","159513",0.8,0.2,0.3],
  ["nas","us","摩根纳斯达克100指数(QDII)人民币","019172","019173","",0.5,0.1,0.2],
  ["short","bond","易方达中债1–3年政金债指数","007364","007365",""],
  ["gold","gold","华夏黄金ETF联接","008701","008702","518850",0.15,0.05,0.35]
];
export const paths = Object.fromEntries(families.flatMap(([group,kind,title,base,c,etf,management,custody,service])=>
  [base,c].filter(Boolean).map((code,i)=>[code,{code,group,kind,base,etf,
    management,custody,service:i?service:0,name:title+(i?"C":"A"),external:!title.startsWith("易方达")}])));

export function disclosure(data,code,day,fresh){
  const spec=paths[code],row=data?.paths?.[spec?.base];
  if(!spec||!row||!fresh(data.day,day)||!fresh(row.day,day,160)||row.checked!==data.day||
     row.day>row.checked||row.etf!==spec.etf||row.kind!==spec.kind||
     !(Number.isFinite(row.portion)&&row.portion>=80&&row.portion<=100)||
     (!row.etf&&row.portion!==100)||data.errors?.some(e=>e.startsWith("paths/"+spec.base+"/")))return null;
  const n={cn:10,us:10,bond:5,gold:0}[row.kind];
  if(!Array.isArray(row.top)||!Array.isArray(row.direct)||row.top.length!==n||
     row.direct.length>(row.kind==="cn"?10:0))return null;
  const pattern={cn:/^\d{5,6}$/,us:/^[A-Z][A-Z.-]{0,8}$/,bond:/^\d{6,10}(?:\.IB)?$/}[row.kind];
  for(const rows of [row.top,row.direct]){
    if(rows.some(r=>!r||!pattern?.test(r.code)||!Number.isFinite(r.weight)||r.weight<=0||r.weight>100)||
       new Set(rows.map(r=>r.code)).size!==rows.length||rows.reduce((s,r)=>s+r.weight,0)>100)return null;
  }
  if(row.direct.reduce((s,r)=>s+r.weight,row.portion)>100.1)return null;
  return row;
}
