// Portfolio amounts are safe whole fen. Only scaled intermediate results need BigInt.
const yuan=new Intl.NumberFormat("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2});
export const formatFen=value=>yuan.format(value/100);

export function inputFen(input,empty=0){
  if(!input.validity.valid)return NaN;
  if(input.value==="")return empty;
  const fen=Math.round(input.valueAsNumber*100);
  return Number.isSafeInteger(fen)?fen:NaN;
}

function unsigned(n){
  if((typeof n!=="bigint"&&!Number.isSafeInteger(n))||n<0)throw new RangeError("金额和权重必须为非负整数");
  return BigInt(n);
}

// Largest remainders. Equal remainders keep the original display order.
export function apportion(total,weights){
  if(!Number.isSafeInteger(total)||total<0)throw new RangeError("预算超出有效范围");
  const scaled=weights.map(unsigned);
  const denom=scaled.reduce((s,n)=>s+n,0n);
  if(!denom||!total)return scaled.map(()=>0);
  const budget=BigInt(total);
  const order=[];
  let left=total;
  const shares=scaled.map((w,i)=>{
    const value=w*budget;
    const share=Number(value/denom);
    left-=share;
    order.push({i,rest:value%denom});
    return share;
  });
  if(left){
    order.sort((a,b)=>a.rest===b.rest?a.i-b.i:a.rest>b.rest?-1:1);
    for(let j=0;j<left;j++)shares[order[j].i]++;
  }
  return shares;
}

// Keep fractional gaps until the final allocation. Never sell overweight holdings.
export function positiveGap(after,weight,balance,base=100){
  const gap=unsigned(after)*unsigned(weight)-unsigned(balance)*unsigned(base);
  return gap>0n?gap:0n;
}

export function gapShares(total,budget,weights,balances,base=10000,unit=1){
  if(weights.length!==balances.length||!Number.isSafeInteger(unit)||unit<=0||
     !Number.isSafeInteger(base)||base<=0||!Number.isSafeInteger(budget)||budget%unit)
    throw new RangeError("补差金额或单位无效");
  const after=unsigned(total)+unsigned(budget);
  const gaps=weights.map((w,i)=>positiveGap(after,w,balances[i],base));
  return apportion(budget/unit,gaps).map(n=>n*unit);
}
