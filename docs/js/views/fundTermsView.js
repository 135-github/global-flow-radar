import {channelText,annualRate,illustration,publicTerms,referenceDay} from "../fundTerms.js";

const pct=n=>n.toFixed(2)+"%";
export function feeNote(row) {
  const t=publicTerms(row);
  if(!t)return "";
  const first=t.firstYear?"首年合计 "+pct(annualRate(t))+"，此后年费 "+pct(t.management+t.custody):"年费 "+pct(annualRate(t));
  return first+" · 申购原费率 "+pct(t.standard)+(t.cap?"（低于 "+t.cap+" 万元）":"");
}

export function termDetails(row) {
  const t=publicTerms(row);
  if(!t)return "";
  const trial=illustration(row,10000,36);
  const tracking=t.group==="pure"?"主动纯债，跟踪误差不适用":t.te==null?"资料页还未披露年化跟踪误差":"年化跟踪误差 "+pct(t.te);
  const tiers=t.redemption.map(([from,rate])=>(from?"满 "+from+" 天起":"不足 7 天")+" "+pct(rate)).join("，");
  const periods=Object.entries(t.periods).map(([year,[start,total,dd]])=>
    `<small>近 ${year} 年（${start} 起） · 总回报 ${pct(total)} · 最大回撤 ${pct(dd)}</small>`).join("");
  return `<details class="fund-facts" data-terms="${row.code}">
    <summary>查资料 · 净值 ${t.nav.toFixed(4)} · ${t.day}</summary>
    <small>${tracking} · 规模 ${t.scale.toFixed(2)} 亿元（${t.scaleDay}）</small>
    ${periods||"<small>尚无完整的一年可比记录。</small>"}
    <small>${feeNote(row)}。管理 ${pct(t.management)}、托管 ${pct(t.custody)}、销售服务 ${pct(t.service)}${t.firstYear?"（仅首年）":""}。</small>
    <small>${t.schedule?"个人新申购份额 · 存量份额按过渡规则核对 · ":""}赎回按每笔持有时长计费 · ${tiers}。</small>
    <small>以原费率投 100 元、持有 36 个月，净值不变时名义费用约 ${(trial.cost/100).toFixed(2)} 元。实际以交易页费率和基金公告为准。</small>
    <small>${channelText(row)}。在售状态、折扣和个人限额以交易页为准。</small>
    <small>${t.checked?"净值经天天基金与新浪同日比对，费率表核对日 "+(t.feeDay||t.checked):"资料截至 "+referenceDay}。历史回报按分红再投计算，已扣运作费。联接基金的管理、托管费计提基数可能扣除目标 ETF 部分。</small>
    <a href="${t.schedule||"https://fundf10.eastmoney.com/jjfl_"+row.code+".html"}" target="_blank" rel="noopener noreferrer">${t.schedule?"基金公司个人费率表":"核对费率"} ↗</a>　
    <a href="https://fund.eastmoney.com/${row.code}.html" target="_blank" rel="noopener noreferrer">核对净值 ↗</a>
    ${t.checked?`<a href="https://stock.finance.sina.com.cn/fundInfo/api/openapi.php/CaihuiFundInfoService.getNav?symbol=${row.code}&amp;datefrom=${t.day}&amp;dateto=${t.day}&amp;page=1&amp;num=150" target="_blank" rel="noopener noreferrer">新浪原记录 ↗</a>`:""}
    ${t.agency?`<a href="https://www.efunds.com.cn/fund/${row.code}/saleschannel.xlsx" target="_blank" rel="noopener noreferrer">基金公司代销表 ↗</a>`:""}
  </details>`;
}

export function sourceSummary(catalog){
  const entries=catalog.map(publicTerms).filter(Boolean);
  const dates=entries.map(t=>t.day).sort();
  const checked=entries.filter(t=>t.checked);
  const errors=entries.filter(t=>t.group!=="pure"&&t.te==null);
  if(!entries.length)return "";
  return `<details class="fund-origin"><summary>资料来源 · ${checked.length} / ${catalog.length} 个份额已比对净值</summary>
    <p>净值日期 ${dates[0]}${dates[0]===dates.at(-1)?"":" 至 "+dates.at(-1)}。天天基金与新浪记录按同一代码和日期比对。历史回报和回撤由天天基金单位及累计净值计算，持有时间不足或序列中断的区间不参与比较。</p>
    <p>费率参考基金公司个人费率表或天天基金档案，未使用渠道折扣。规模与跟踪误差来自天天基金档案。${errors.length?errors.length+" 个指数份额的资料页还未披露跟踪误差。":""}各份额下的「查资料」可查看原始记录。</p>
    <p>${checked.filter(t=>t.agency==="listed").length} 个份额的基金公司名录列有蚂蚁基金。其余份额未取得可核实的名录，不据此判定停售。交易限额和个人折扣请查看下单页。</p></details>`;
}
