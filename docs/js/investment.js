import {apportion} from "./fundBook.js";

// Examples describe the use of NEW money. Deliberately independent of account records,
// the position-size calculator and the dealer's order limits.
export const horizons={
  fixed:"按时要用",
  flex:"1–3 年可延后",
  long:"5 年以上"
};

const rules={
  large:["核心","用一家低成本沪深300联接持有大盘企业，集中每月投入。","比较同指数份额的实际费用与跟踪偏差。已有一只合适的就沿用。"],
  broad:["核心","用中证A500分散行业。已有沪深300时，先选一条长期投入的主线。","对照两只基金同季前十大持仓和总费用，重合明显时停止重复投入。"],
  sp:["核心","通过标普500分散地区和行业。按计划分批，额度用完就把余款留到下一期。","核对汇率敞口和申购额度，避免把未成交预算挪给纳指。"],
  lowvol:["分红","用红利低波100补充现金分红。检验派息能否靠企业持续经营维持。","看重仓企业近三年派息和盈利。实业看自由现金流，银行看资本充足率和不良率。"],
  dividend:["分红","分享成熟企业派息，优先选一种红利策略，合并检查行业集中度。","对照重仓企业派息、经营现金和负债。资源股要单看商品价格回落后的利润。"],
  nas:["成长","作为美股成长补充，先把与标普500重合的科技龙头合并计算。","看资本开支增长后，自由现金流能否同步增长。"],
  gem:["成长","先跟踪制造与设备龙头的回款，再考虑小额参与。","连续两期对照扣非利润、应收账款和经营现金流。"],
  medical:["行业","医疗看设备订单和医院回款。把它放在宽基之后，单独限制投入。","连续两期核对核心企业扣非利润、经营现金流和应收周转。"],
  hktech:["行业","恒生科技单独看平台盈利和云业务现金流，先核对手里的是恒指还是恒生科技。","连续两期对照云业务利润和资本支出后的现金流。"],
  growth:["成长","已有创业板或纳指时，先检查成长风格是否过于集中。","盈利增速回落时，用现金流和资本回报决定是否继续。"],
  value:["风格","价值100放在宽基之后，重点找盈利稳定、股东回报上升的企业。","若低估值伴随利润持续下滑，停止追加并重看财报。"],
  short:["短期债券","用一只短期限政策性金融债基金管理可以延后使用的钱。","核对到账日和赎回费。用款日期确定后提前转到随取账户。"],
  bank:["短期债券","1–3 年国开债与短期政金债用途相近，新增资金选一种即可。","比较久期、费率和赎回安排。"],
  medium:["中期债券","用于中期配置。近期要用的钱缩短期限。","对照组合久期和未来支出日期。"],
  long:["长债","单列为利率敏感资产，近期支出交给现金和短债。","利率上行时检查久期损失是否超过承受范围。"],
  pure:["纯债","先拆开信用风险和久期，再决定它能承担多少稳定仓位。","看前五大债券集中度、杠杆和历史回撤。"],
  gold:["分散","把黄金作为小比例分散工具，超过自定目标时由其他方向接收新钱。","定期检查实际占比，结合人民币金价和基金跟踪偏差复核。"]
};
export function role(group){
  return rules[group]||["其他","先确认跟踪对象和持有目的，再安排新钱。","核对基金合同、资产范围和退出成本。"];
}

export function priceCall(m){
  if(!m)return "缺价格依据";
  if(Math.min(m.peRank,m.pbRank)>=80)return "价格偏高";
  if(Math.max(m.peRank,m.pbRank)<=20)return "价格有吸引力";
  if(Math.abs(m.peRank-m.pbRank)>=40)return "盈利与净资产信号分歧";
  if(Math.max(m.peRank,m.pbRank)>=80)return "一项偏贵";
  return "价格居中";
}

export function investmentView(group,mode,m,info={}){
  const [kind,why,review]=role(group);
  const price=priceCall(m);
  const near=mode!=="long",short=["short","bank"].includes(group);
  let action;
  if(mode==="fixed")action="按期要用，留足本金";
  else if(near)action=short?"优先用短债搭配货币基金":"这笔钱先跳过"+kind+"方向";
  else if(short)action="短债承担组合缓冲";
  else if(["长债","纯债","中期债券","分散"].includes(kind))action=kind==="分散"?"只补分散配置的缺口":"先核对期限和利率风险";
  else if(price==="价格偏高")action=info.sameAmount===0?"暂缓首次投入":"保留已有份额，暂停追加";
  else if(kind==="核心")action="优先定投，选一只同类基金";
  else if(kind==="分红")action=!m?"保留观察，先更新同指数估值":Math.max(m.peRank,m.pbRank)<=50?"优先复查派息，再分批投入":"等估值回到中间区域再补";
  else action=price==="价格有吸引力"?"优先研究盈利修复，暂缓投入":"先把宽基配齐";
  const reason=mode==="fixed"?"到期要足额支付，首选可以按时取出的银行存款。":
    near&&!short?"一年后就可能要取钱。把这笔钱交给现金管理和短期政金债，长线计划单独安排。":why;
  const follow=group==="lowvol"&&m&&Math.max(m.peRank,m.pbRank)>50?"等同一口径的市盈率和市净率都回到历史中位或以下，再查派息质量。"+review:review;
  const evidence=info.assessed?.length?"已核对 "+info.assessed.length+" 家披露企业，其中 "+info.quality.length+" 家经营过筛，"+info.dividend.length+" 家同时通过派息筛选。":"";
  return {action,kind,reason,follow,price,evidence};
}

export function newMoney(mode,amount,income){
  if(!Object.hasOwn(horizons,mode)||!Number.isSafeInteger(amount)||amount<1||amount>1e8)return null;
  const review=income?.code==="930955"&&Math.max(income.peRank,income.pbRank)<=50;
  const targets=mode==="fixed"?[["deposit",100]]:
    mode==="flex"?[["cash",50],["short",50]]:
    [["large",30],["sp",20],["short",30],["gold",5],[review?"incomeReview":"reserve",15]];
  const parts=apportion(amount,targets.map(([,pct])=>pct));
  return targets.map(([group,weight],i)=>({group,weight,amount:parts[i]}));
}

export function businessCall(c,exposure){
  if(c.financial)return "单列金融企业。先核对资本充足率、资产质量和派息，再决定是否通过基金增加敞口。";
  if(!c.qualityReady)return "先补齐财报和同行对照，暂不把它列作选这只基金的理由。";
  if(!c.quality)return "跳过这家企业，下一份报告先看"+(c.reasons?.[0]||"经营指标未达标")+"这一项能否改善。";
  if(!c.dividend)return "保留为盈利型候选。分红组合优先找现金能持续覆盖派息的企业。";
  if(c.trap)return "暂缓跟踪这笔折价。先核对"+(c.risks?.[0]||"经营变化")+"，再看价格。";
  if(!c.candidate)return "经营和派息通过，放进跟踪名单。等同行折价和自身估值同时满足条件再排到前面。";
  if(!Number.isFinite(exposure)||exposure<=0||exposure>100)return "列为重点企业。先找有直接持仓证据的基金。";
  return "列为重点企业。每投这只基金 100 元，按报告期权重约有 "+exposure.toFixed(2)+" 元投向它。先看整个组合是否值得持有。";
}

// One year, no external cash flows. Per-share distributions use the actual reinvestment NAV.
export function dividendYear({mode,growth,rate,frequency,events}){
  if(!Number.isFinite(growth)||growth< -100||growth>10000)return null;
  let shares=1;
  if(mode==="model"){
    if(![1,2,4,12].includes(frequency)||!Number.isFinite(rate)||rate<0||rate>100)return null;
    shares=(1+rate/(100*frequency))**frequency;
  }else if(mode==="actual"){
    if(!Array.isArray(events)||!events.length||events.length>12)return null;
    for(const [amount,nav] of events){
      if(!Number.isFinite(amount)||amount<0||!Number.isFinite(nav)||nav<=0)return null;
      shares*=1+amount/(10*nav);
    }
  }else if(mode!=="total")return null;
  const factor=(1+growth/100)*shares;
  if(!Number.isFinite(factor)||factor>1e6)return null;
  return {value:factor*100,annual:(factor-1)*100,extra:(shares-1)*100};
}

// Round the terminal balance once, so displayed profit reconciles to the cent.
export function dividendBalance(principal,result){
  if(!Number.isFinite(principal)||principal<=0||!Number.isFinite(result?.value)||result.value<0)return null;
  const cents=Math.round(principal*100);
  if(cents<1||!Number.isSafeInteger(cents)||Math.abs(cents/100-principal)>1e-8)return null;
  const scaled=cents*result.value/100;
  const end=Math.round(scaled+Number.EPSILON*scaled);
  if(!Number.isSafeInteger(end))return null;
  return {end:end/100,profit:(end-cents)/100};
}
