import"./studio-panel-styles-CZ0QUySt.js";import{e as h,n as J,l as X,A as Z,B as ee,k as te,b as A,i as L,f as ne}from"../main.js";import{l as le,s as se}from"./wealthOs-Th9I156C.js";import{l as ae}from"./wealthContext-DatyCMX1.js";import{e as V,b as oe}from"./bookLenses-BsujyvPx.js";const j="gfr_sentinel_rules_v1",D=[{metric:"temperatures.CN.score",label:"A股 5因子温度 (510300)",unit:"分",category:"市场温度",defaultOp:"<=",defaultVal:25},{metric:"temperatures.US.score",label:"美股 5因子温度 (SPY)",unit:"分",category:"市场温度",defaultOp:">=",defaultVal:80},{metric:"temperatures.HK.score",label:"港股 5因子温度 (HSI)",unit:"分",category:"市场温度",defaultOp:"<=",defaultVal:25},{metric:"bonds.cn_10y",label:"中债 10Y 收益率",unit:"%",category:"利率曲线",defaultOp:"<=",defaultVal:1.6},{metric:"bonds.us_10y",label:"美债 10Y 收益率",unit:"%",category:"利率曲线",defaultOp:">=",defaultVal:4.5},{metric:"bonds.us_cn_10y_bp",label:"中美 10Y 利差",unit:"bp",category:"利率曲线",defaultOp:">=",defaultVal:300},{metric:"overview.cn_etf_total_net_flow_yi",label:"A股8只宽基单日净申赎",unit:"亿元",category:"资金流向",defaultOp:">=",defaultVal:50},{metric:"overview.cn_etf_broad_5d_yi",label:"A股8只宽基5日净申赎",unit:"亿元",category:"资金流向",defaultOp:">=",defaultVal:100},{metric:"southbound.sum_5d_yi_hkd",label:"港股通南向5日净买额",unit:"亿港元",category:"资金流向",defaultOp:">=",defaultVal:100},{metric:"macro.us_net_liq_delta_4w_b",label:"美元净流动性4周变动",unit:"B",category:"宏观水龙头",defaultOp:"<=",defaultVal:-100},{metric:"macro.us_real_10y",label:"美国 10Y 实际利率 (TIPS)",unit:"%",category:"宏观水龙头",defaultOp:">=",defaultVal:2.5},{metric:"macro.cn_m1_m2_gap",label:"中国 M1−M2 剪刀差",unit:"pp",category:"宏观水龙头",defaultOp:">=",defaultVal:0},{metric:"positioning.cot.GOLD.pct_3y",label:"CFTC 黄金净持仓3年分位",unit:"%",category:"机构持仓",defaultOp:">=",defaultVal:85},{metric:"positioning.cot.SPX.pct_3y",label:"CFTC 标普净持仓3年分位",unit:"%",category:"机构持仓",defaultOp:"<=",defaultVal:15},{metric:"symbol.QQQ.drawdown_52w_pct",label:"纳指 QQQ 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-15},{metric:"symbol.510300.drawdown_52w_pct",label:"沪深300ETF 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-20},{metric:"symbol.GLD.drawdown_52w_pct",label:"黄金 GLD 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-10}];function x(t){return t!=null&&t!==""&&typeof t!="boolean"&&Number.isFinite(Number(t))?Number(t):null}function C(t,n=""){const s=x(t);return s===null?"—":n==="bp"?`${s>0?"+":""}${Math.round(s)} bp`:n==="亿元"||n==="亿港元"?`${s>0?"+":""}${s.toFixed(2)} ${n}`:n==="B"?`${s>0?"+":""}${s.toFixed(1)} B`:n==="%"?`${Math.abs(s)<10?s.toFixed(3):s.toFixed(1)}%`:n==="分"?`${s.toFixed(1)} 分`:n==="pp"?`${s>0?"+":""}${s.toFixed(2)} pp`:`${s.toFixed(2)}${n?` ${n}`:""}`}function M(t,n,s=null,m=null){const e=n||{},v=s||{},r=m||{};if(t.startsWith("temperatures.")&&t.endsWith(".score")){const i=t.split(".")[1],o=e.temperatures?.[i];return{value:x(o?.score),asOf:o?.as_of||null}}if(t==="bonds.cn_10y"){const i=(e.bonds?.cn_curve||[]).find(o=>o.tenor==="10Y");return{value:x(i?.yield),asOf:i?.as_of||null}}if(t==="bonds.us_10y"){const i=(e.bonds?.us_curve||[]).find(o=>o.tenor==="10Y");return{value:x(i?.yield),asOf:i?.as_of||null}}if(t==="bonds.us_cn_10y_bp"){const i=e.bonds?.spreads||{};return{value:x(i.us_cn_10y_bp),asOf:i.spread_date||null}}if(t==="overview.cn_etf_total_net_flow_yi"){const i=e.meta?.sources?.cn_etf||{};return{value:x(e.overview?.cn_etf_total_net_flow_yi),asOf:i.flow_as_of||i.as_of||null}}if(t==="overview.cn_etf_broad_5d_yi"){const i=(e.cn_etfs||[]).filter(o=>o?.is_broad);return i.length===8&&i.every(o=>x(o.flow_5d_yi)!==null)?{value:Number(i.reduce((b,y)=>b+Number(y.flow_5d_yi),0).toFixed(2)),asOf:i[0]?.flow_as_of||null}:{value:null,asOf:null}}if(t==="southbound.sum_5d_yi_hkd")return{value:x(e.southbound?.sum_5d_yi_hkd),asOf:e.southbound?.as_of||null};if(t==="macro.us_net_liq_delta_4w_b"){const i=v.series?.us_net_liquidity?.latest||{};return{value:x(i.delta_4w_b),asOf:i.date||null}}if(t==="macro.us_real_10y"){const i=v.series?.us_real_yields?.latest||{};return{value:x(i.real_10y),asOf:i.date||null}}if(t==="macro.cn_m1_m2_gap"){const i=v.series?.cn_money_supply?.latest||{};return{value:x(i.m1_m2_gap),asOf:i.date||null}}if(t.startsWith("positioning.cot.")&&t.endsWith(".pct_3y")){const i=t.split(".")[2]?.toUpperCase(),o=(r.cot?.contracts||[]).find(y=>String(y.id||"").toUpperCase()===i),b=o?.latest||{};return{value:x(b.percentile_3y??o?.pct_3y),asOf:b.date||o?.as_of||null}}if(t.startsWith("symbol.")){const[,i,o]=t.split("."),y=[...e.global_markets||[],...e.cn_etfs||[]].find(u=>String(u.id)===i);return{value:x(y?.[o]),asOf:y?.as_of||null}}return{value:null,asOf:null}}function ie(t,n,s){return n==="<="?t<=s:n==="<"?t<s:n===">="?t>=s:n===">"?t>s:n==="=="?Math.abs(t-s)<1e-9:!1}function re(t,n,s=null,m=null){const e=[];let v=0,r=0,i=0;for(let o=0;o<(t||[]).length;o++){const b=t[o]||{},y=b.enabled!==!1,u=b.unit||"",f=x(b.threshold),E=["<=","<",">=",">","=="].includes(b.operator)?b.operator:"<=";if(!y){e.push({...b,enabled:!1,actual:null,actual_text:"已暂停",threshold_text:`${E} ${C(f,u)}`,as_of:null,triggered:!1,status:"disabled"});continue}const{value:g,asOf:I}=M(String(b.metric||""),n,s,m);let c="nodata",T=!1;g!==null&&f!==null?(T=ie(g,E,f),c=T?"triggered":"normal",T?v+=1:r+=1):i+=1,e.push({...b,enabled:!0,actual:g,actual_text:C(g,u),threshold_text:`${E} ${C(f,u)}`,as_of:I,triggered:T,status:c})}return{summary:{total_rules:e.length,enabled_rules:e.filter(o=>o.enabled).length,triggered_count:v,normal_count:r,nodata_count:i},results:e}}function ce({latest:t,macro:n=null,positioning:s=null,sentinel:m=null,wealthSummary:e=null,institutions:v=null}={}){const r=t||{},i=r.batch_id||"—",o=r.meta?.trade_date||"—",b=[];let y=1;const u=(_,S,N,P,O)=>{b.push({id:`D${y++}`,key:O,label:_,valueText:S,asOf:N||o,source:P})},f=r.temperatures?.CN;x(f?.score)!==null&&u("A股5因子位置温度 (510300)",`${Number(f.score).toFixed(1)}/100 (${f.zone_label||""})`,f.as_of,"上交所/5Y日线","cn_temp");const E=r.temperatures?.US;x(E?.score)!==null&&u("美股5因子位置温度 (SPY)",`${Number(E.score).toFixed(1)}/100 (${E.zone_label||""})`,E.as_of,"NYSE/5Y日线","us_temp");const g=r.temperatures?.HK;x(g?.score)!==null&&u("港股5因子位置温度 (HSI)",`${Number(g.score).toFixed(1)}/100 (${g.zone_label||""})`,g.as_of,"恒生指数/5Y日线","hk_temp");const I=(r.bonds?.cn_curve||[]).find(_=>_.tenor==="10Y");x(I?.yield)!==null&&u("中债10年期国债收益率",`${Number(I.yield).toFixed(3)}% (日变动 ${C(I.change_bp,"bp")})`,I.as_of,"中债估值中心","cn_10y");const c=(r.bonds?.us_curve||[]).find(_=>_.tenor==="10Y");x(c?.yield)!==null&&u("美债10年期国债收益率",`${Number(c.yield).toFixed(3)}% (日变动 ${C(c.change_bp,"bp")})`,c.as_of,"美国财政部","us_10y");const T=r.bonds?.spreads||{};x(T.us_cn_10y_bp)!==null&&u("中美10Y国债利差",`${C(T.us_cn_10y_bp,"bp")}`,T.spread_date,"同日曲线差值","us_cn_spread");const B=M("overview.cn_etf_broad_5d_yi",r);B.value!==null?u("A股8只宽基ETF 5日净申赎",C(B.value,"亿元"),B.asOf,"上交所/深交所份额×NAV","broad_5d"):x(r.overview?.cn_etf_total_net_flow_yi)!==null&&u("A股8只宽基ETF 单日净申赎",C(r.overview.cn_etf_total_net_flow_yi,"亿元"),r.meta?.sources?.cn_etf?.flow_as_of,"上交所/深交所份额×NAV","broad_1d"),x(r.southbound?.sum_5d_yi_hkd)!==null&&u("港股通南向5日累计净买额",C(r.southbound.sum_5d_yi_hkd,"亿港元"),r.southbound.as_of,"港交所/沪深交易所","southbound_5d");const a=n?.series?.us_net_liquidity?.latest;x(a?.net_liq_t)!==null&&u("美元净流动性 (SOMA−TGA−RRP)",`$${Number(a.net_liq_t).toFixed(3)}T (4周 ${C(a.delta_4w_b,"B")})`,a.date,"纽约联储+美国财政部","us_net_liq");const l=n?.series?.us_real_yields?.latest;x(l?.real_10y)!==null&&u("美国10Y TIPS实际利率",`${Number(l.real_10y).toFixed(2)}% (通胀预期 ${x(l.breakeven_10y)?.toFixed(2)??"—"}%)`,l.date,"美国财政部TIPS","us_real_10y");const d=n?.series?.cn_money_supply?.latest;x(d?.m1_m2_gap)!==null&&u("中国 M1−M2 剪刀差",C(d.m1_m2_gap,"pp"),d.date,"中国人民银行","cn_m1_m2");const p=(s?.cot?.contracts||[]).find(_=>_.id==="GOLD");x(p?.latest?.percentile_3y)!==null&&u("CFTC 黄金机构净持仓3年分位",`${Number(p.latest.percentile_3y).toFixed(1)}% (${p.latest.zone_label||""})`,p.latest.date,"CFTC官方周报","cot_gold");const $=r.qdii_monitor?.items||[];if($.length){const _=[...$].filter(S=>x(S.premium_pct)!==null).sort((S,N)=>Number(N.premium_pct)-Number(S.premium_pct))[0];_&&u(`跨境QDII最高折溢价 (${_.id})`,`${C(_.premium_pct,"%")} (${_.status_label||""})`,_.nav_as_of,"东方财富官方NAV比对","qdii_max_prem")}if(m?.summary&&Number.isFinite(Number(m.summary.triggered_count))&&u("主动哨兵触发状态",`${m.summary.triggered_count}/${m.summary.enabled_rules} 条触发`,m.as_of,"主动哨兵引擎","sentinel"),e&&x(e.totalMarketValueCny)>0&&u("本机账本资产结构 X-Ray (仅比例)",`权益 ${Number(e.equityPct||0).toFixed(1)}% / 固收 ${Number(e.bondPct||0).toFixed(1)}% / 黄金 ${Number(e.goldPct||0).toFixed(1)}% (单标的最高 ${Number(e.topAssetPct||0).toFixed(1)}%)`,o,"本机 V9.0 隐私账本","local_xray"),t||n){const _=V({latest:t,macro:n,positioning:s,institutions:v});_?.summary?.compactLine&&u("四大名著规则透镜实测",_.summary.compactLine,o,"V19.3 名著量化规则引擎","book_lenses")}return{batch_id:i,trade_date:o,facts:b}}function w(t,n){return(t?.facts||[]).find(s=>s.key===n)||null}function de(t,n,s=""){if(!(n?.facts||[]).length)return"当前尚未加载有效市场快照，请等待顶部数据同步完成后再试。";const e=String(s||"").trim(),v=w(n,"cn_temp"),r=w(n,"us_temp"),i=w(n,"hk_temp"),o=w(n,"cn_10y"),b=w(n,"us_10y"),y=w(n,"us_cn_spread"),u=w(n,"broad_5d")||w(n,"broad_1d"),f=w(n,"us_net_liq"),E=w(n,"us_real_10y"),g=w(n,"cot_gold");w(n,"qdii_max_prem");const I=w(n,"local_xray"),c=a=>a?`[${a.id}]`:"";if(t==="ic_debate")return Y(n,s).markdown;if(t==="plain_explainer")return[`### 宏观与债市大白话原理解读（批次 ${n.batch_id} · 截至 ${n.trade_date}）`,e?`> 结合您的提问焦点：「${e}」`:"","","1. **为什么国债收益率数字看着不高，债基的净值却会波动？**",o?`   当前中国 10 年期国债收益率为 ${o.valueText} ${c(o)}（截至 ${o.asOf}）。可以把它理解成“全市场无风险借条的统一利息标尺”：当银行存款和新发国债利率走低时，手里早已锁定的高息老债券就更值钱，二级市场价格上涨；反之若利率回升，老债券票面价格会承压，且剩余期限越长（久期越大），同等利率波动带来的价格起伏越明显。`:"   当前中债收益率曲线数据暂缺，待同步后展示最新期限结构。","","2. **中美利差和全球流动性水龙头现在处于什么位置？**",b&&y?`   美国 10 年期国债收益率目前在 ${b.valueText} ${c(b)}，中美 10Y 利差为 ${y.valueText} ${c(y)}。这意味着美元端无风险票息仍显著高于人民币端，汇率与跨境套息成本会放大未锁汇海外资产的本币波动。`+(f?` 同时，美元净流动性水龙头（美联储持债减去财政部存款和逆回购）最新读数为 ${f.valueText} ${c(f)}，决定全球风险资产的宏观水位。`:""):"   美债与跨境利差数据待补齐。","","3. **股市位置温度与真金白银的申赎流向怎么看？**",[v?`A 股核心 5 因子位置温度 ${v.valueText} ${c(v)}`:null,r?`美股大盘温度 ${r.valueText} ${c(r)}`:null,i?`港股大盘温度 ${i.valueText} ${c(i)}`:null].filter(Boolean).join("，")+(u?`；资金层面，A 股 8 只宽基 ETF 近期净申赎为 ${u.valueText} ${c(u)}（按交易所官方份额变化乘以单位净值测算）。温度计只刻画价格在近 1–3 年历史区间里的相对位置，不代表未来涨跌方向。`:"。"),"","> 客观边界说明：以上全部引用当前快照核验数值，仅作金融机制科普与数据翻译，不构成任何投资或买卖建议。"].filter(l=>l!==void 0).join(`
`);if(t==="devils_advocate")return[`### 魔鬼代言人：基于当前真实数据的 5 条客观反方风险审讯（批次 ${n.batch_id}）`,e?`> 审讯对象：「${e}」`:"> 审讯对象：跨市场股 / 债 / 黄金均衡配置框架",I?`> 已结合本机隐私账本比例（仅结构占比）：${I.valueText} ${c(I)}`:"","",`1. **久期与利率反弹回本周期风险** ${c(o)}`,o?`   当前中债 10Y 仅 ${o.valueText} ${c(o)}，静态票息安全垫相对薄。若未来通胀或财政发债引发收益率上行 50bp，长久期利率债（10Y–30Y）的资本利得回撤往往需要数年静态票息才能抹平（可在「研究与回测 → 债券久期凸性模拟器」核验精确回本月份）。`:"   利率处于低位时，长久期债券的凸性保护不足以抵消剧烈利率上行带来的资本利得回撤。","",`2. **汇率敞口与中美高利差的反噬风险** ${c(y)} ${c(b)}`,y?`   当前中美 10Y 利差达 ${y.valueText} ${c(y)}，美国 10Y 名义收益率 ${b?.valueText||"—"} ${c(b)}`+(E?`、TIPS 实际利率 ${E.valueText} ${c(E)}`:"")+"。若美元周期见顶或人民币阶段性升值，未对冲汇率的海外资产可能出现「美元资产涨、折合人民币收益被汇率吞噬」的乘数损耗。":"   跨币种资产同时承担底层价格波动与汇兑损益双重风险。","",`3. **风险预算高度集中于权益的「伪分散」陷阱** ${c(v)} ${c(r)}`,`   即便资金上采用「高比例债券 + 低比例股票」，由于权益波动率通常是短债的 5–10 倍，真实风险贡献（CRC）往往超过 80% 仍由股票主导。当前美股温度 ${r?.valueText||"—"} ${c(r)}、A 股温度 ${v?.valueText||"—"} ${c(v)}，若遭遇跨市场流动性冲击（股债同跌），表面低股比未必能平滑账面波动。`,"",`4. **拥挤交易、QDII 溢价与流动性摩擦** ${c(g)} ${c(u)}`,(g?`   CFTC 黄金机构净持仓 3 年分位位于 ${g.valueText} ${c(g)}，`:"")+(u?`A 股宽基 ETF 申赎为 ${u.valueText} ${c(u)}，`:"")+"而跨境 QDII ETF 在外汇额度受限时常出现高额二级市场溢价（远高于 T-1 净值），盲目追高溢价或忽视 7 天内 1.50% 短期赎回费都会直接侵蚀真实复利。","",`5. **历史相关性失效与极端尾部压力** ${c(f)}`,f?`   美元净流动性最新为 ${f.valueText} ${c(f)}。历史数据显示在 2022 年激进加息等「股债双杀」阶段，常规负相关假设可能短时失效；建议对照个人投资宪章（IPS）中的应急现金垫底线与最大单标的集中度护栏做纪律核对。`:"   股债负相关并非恒定不变，高通胀与流动性收缩阶段可能出现股债同跌，需留足独立应急流动垫。","","> 以上 5 条均为客观数学与历史机制反方压力检查点，不构成买卖决策意见。"].filter(l=>l!==void 0).join(`
`);const T=e||"拟核验的宽基/行业 ETF 或个股";return[`### 官方公告与权威数据尽调核对清单（批次 ${n.batch_id} · 截至 ${n.trade_date}）`,`> 核验主题：「${T}」`,"",`1. **宏观与资金背景对齐** ${c(v)} ${c(r)} ${c(o)} ${c(b)}`,`   - 核对当日市场基准位置：A 股温度 ${v?.valueText||"—"} ${c(v)}，美股温度 ${r?.valueText||"—"} ${c(r)}，中债 10Y ${o?.valueText||"—"} ${c(o)}，美债 10Y ${b?.valueText||"—"} ${c(b)}。`,u?`   - 核对宽基资金流背景：A 股 8 只宽基 ETF 净申赎 ${u.valueText} ${c(u)}。`:"","","2. **官方原始披露核验通道**","   - **A 股 / 境内基金**：登录上交所 / 深交所 ETF 份额规模页面与巨潮资讯网（CNINFO），核对招募说明书中的管理费、托管费、销售服务费与赎回费阶梯（重点确认 <7 天 1.50% 与 30 天 / 365 天免赎回费节点）。","   - **港股标的**：登录港交所披露易（HKEXnews），核对最新年报/中报派息记录、红利税口径及联交所南向持股比例变化。","   - **美股 / 跨境 ETF**：登录 SEC EDGAR 检索最新 10-K / 10-Q / N-CSR 或 13F 季度机构持仓，核对费用率（Expense Ratio）、追踪误差与资产规模（AUM）。","","3. **核心财务与结构风险核查 4 要素**","   - 现金流质量：经营性现金流净额是否持续覆盖净利润与资本开支（ETF 则核对跟踪偏离度与折溢价率）。","   - 费用与税务损耗：长期持有复利中，A 类 vs C 类年化销售服务费差异及股息预扣税影响。","   - 份额异常变动：若单日份额变动超 20%，核对是否存在折算/拆分或机构集中申赎。",`   - 纪律匹配度：对照本机 V9.0 个人投资宪章（IPS）检查是否突破单一标的集中度上限${I?`（当前账本状态：${I.valueText} ${c(I)}）`:""}。`,"","> 注：本清单用于引导查阅交易所与监管机构原始公告，严禁以二级解读替代法定文件。"].filter(Boolean).join(`
`)}function Y(t,n=""){t?.facts;const s=String(n||"").trim()||"当前跨市场股债金配置与宏观水位评估",m=w(t,"cn_temp"),e=w(t,"us_temp"),v=w(t,"hk_temp"),r=w(t,"cn_10y"),i=w(t,"us_10y"),o=w(t,"us_cn_spread"),b=w(t,"broad_5d")||w(t,"broad_1d"),y=w(t,"us_net_liq"),u=w(t,"us_real_10y"),f=w(t,"cn_m1_m2"),E=w(t,"cot_gold"),g=w(t,"qdii_max_prem"),I=w(t,"local_xray"),c=w(t,"book_lenses"),T=l=>l?`[${l.id}]`:"",B=[{id:"macro",role:"席位 A · 宏观水龙头视角",badge:"流动性与利率锚",points:[y?`全球美元净流动性水位最新为 ${y.valueText} ${T(y)}，配合美国 10Y TIPS 实际利率 ${u?`${u.valueText} ${T(u)}`:"待同步"}，共同锚定海外风险资产估值中枢。`:"海外美元净流动性与 TIPS 实际利率构成全球权益与黄金的宏观定价锚。",i&&r?`中美利率周期显著分化：美债 10Y ${i.valueText} ${T(i)} vs 中债 10Y ${r.valueText} ${T(r)}，中美 10Y 利差达 ${o?`${o.valueText} ${T(o)}`:"高位"}；国内 M1−M2 剪刀差 ${f?`${f.valueText} ${T(f)}`:"观察中"}。`:"跨市场利率剪刀差决定跨境资金套息与国内固收定价节奏。",b?`资金流层面，A 股宽基 ETF 近期净申赎 ${b.valueText} ${T(b)}，CFTC 黄金机构净持仓 3 年分位 ${E?`${E.valueText} ${T(E)}`:"跟踪中"}。`:"宽基 ETF 官方份额申赎与 CFTC 期货持仓可交叉印证机构资金流向。",...c?[`名著周期框架实盘对照（达利欧/辜朝明）：${c.valueText} ${T(c)}。`]:[]]},{id:"risk",role:"席位 B · 魔鬼反方与风控席",badge:"尾部压力与隐性摩擦",points:[g?`跨境溢价摩擦警报：当前监测到跨境 QDII 最高溢价 ${g.valueText} ${T(g)}，二级市场显著偏离官方 NAV 时盲目追高将承担溢价均值回归损耗。`:"跨境 QDII 额度受限时易出现高溢价，需优先核验官方 NAV 折溢价率。",r?`长债久期反弹压力：中债 10Y 处于 ${r.valueText} ${T(r)}，静态票息缓冲偏薄；若遇利率上行冲击，10Y–30Y 长债价格回撤需要较长票息回本周期。`:"低利率环境下长久期债券的利率反弹回撤弹性需重点压力测试。",e&&m?`权益风险集中度与相关性失效：美股温度 ${e.valueText} ${T(e)}、A 股温度 ${m.valueText} ${T(m)}、港股温度 ${v?`${v.valueText} ${T(v)}`:"—"}。即便名义股比偏低，高波动权益仍主导组合 70%+ 风险贡献，滞胀环境下股债可能阶段性同跌。`:"须警惕名义权重分散但风险贡献（CRC）高度集中于单一权益资产的假象。"]},{id:"charter",role:"席位 C · 个人宪章与执行纪律席",badge:"IPS 护栏与费率核对",points:[I?`本机账本结构核对：${I.valueText} ${T(I)}，建议逐项对照个人自设 IPS 权益上限、固收底线、单一标的集中度及应急现金垫要求。`:"建议勾选「允许引用本机账本比例」或在 V9.0 财富 OS 录入真实批次，以自动核验个人 IPS 宪章偏离度。","发薪日与再平衡纪律：优先通过 V14.0 免卖单 KKT 路由用新增现金填平低配大类（卖出摩擦 ¥0），高溢价标的触发熔断时暂存短债/现金安全垫，避开公募 <7 天 1.50% 短期惩罚费。","行动前 3 项客观核查：① 核验 V12 条件雷达价格阶梯与 5 年历史胜率；② 在 V16 宏观冲击作战室检验极端情景下净值抗压；③ 任何执行动作同步封印一条含当下快照的决策复盘日记。"]}],a=[`### 三席虚拟投委会联席辩论（批次 ${t?.batch_id||"—"} · 截至 ${t?.trade_date||"—"}）`,`> 议题焦点：「${s}」 · 全部结论强制绑定真实 [D#] 数据编号，零预测、非投资建议`,"",...B.flatMap(l=>[`### ${l.role}（${l.badge}）`,...l.points.map(d=>`- ${d}`),""]),"> 合规声明：三席视角分别从宏观流动性、尾部风控与个人纪律框架做客观事实对照，不构成具体买卖或仓位指令。"].join(`
`);return{batch_id:t?.batch_id||"—",trade_date:t?.trade_date||"—",topic:s,seats:B,markdown:a}}function q(t,n,s=""){const m=(n?.facts||[]).map(i=>`- [${i.id}] ${i.label}: ${i.valueText} (截至 ${i.asOf}, 来源: ${i.source})`).join(`
`),v=["你是 Global Flow Radar 的可核验投研副驾驶。必须严格遵守以下硬性红线：","1. 【强引用防幻觉】任何引用的具体数值必须严格来自下方数据快照，并在对应句子末尾标注引用编号（如 [D1]、[D3]）；严禁编造或推测未提供的数据，缺失项必须写「数据缺失」。","2. 【绝对中立合规】严禁给出买卖意见、目标价预测、仓位操作指引或情绪化结论；仅呈现客观事实、数学机制与风险检查点。","3. 【结构清晰】使用简洁中文分点作答，末尾附一句免责提示。",{plain_explainer:"任务：将下方已核验数据用通俗易懂、连只存银行的家人也能理解的中文客观原理解读出来，分 3-4 条说明利率、流动性与市场位置机制。",devils_advocate:"任务：扮演客观冷静的「魔鬼代言人」，针对用户的思路和当前已核验数据，列出 5 条最尖锐的客观反方风险（涵盖久期、汇率、风险集中度、费率/溢价、极端流动性冲击）。",filing_checklist:"任务：围绕用户输入的代码或主题，生成一份面向交易所/SEC EDGAR/巨潮/披露易原始文件的客观尽调核验清单，列明需要核查的费率、现金流、分红与折溢价字段。",ic_debate:"任务：扮演三席虚拟投委会（席位A 宏观水龙头 / 席位B 魔鬼反方与风控 / 席位C 个人IPS宪章与纪律核查），分三栏客观交叉辩论，每句引用必须带 [D#] 编号，严禁给出买卖建议。"}[t]||"任务：严格基于下方已核验数据做客观事实解读。"].join(`
`),r=[`【已封存实时数据快照 | batch_id: ${n?.batch_id||"—"} | 日期: ${n?.trade_date||"—"}】`,m||"（无可用数据）","","【用户补充问题 / 思路】",String(s||"").trim()||"请结合今日快照直接展开分析。"].join(`
`);return{systemPrompt:v,userPrompt:r,fullCopyPrompt:`${v}

${r}`}}const ue=[["建","议买","入"].join(""),["建","议卖","出"].join(""),["强","烈推","荐"].join(""),["抄","底"].join(""),["逃","顶"].join(""),["全","仓杀","入"].join(""),["目","标价"].join("")];function me(t,n){const s=new Set((n?.facts||[]).map(o=>o.id)),m=String(t||"").match(/\[D\d+\]/g)||[],e=[...new Set(m.map(o=>o.slice(1,-1)))],v=e.filter(o=>s.has(o)),r=e.filter(o=>!s.has(o)),i=ue.filter(o=>String(t||"").includes(o));return{totalAvailableFacts:s.size,verifiedCount:v.length,verifiedIds:v,unknownIds:r,adviceFlagCount:i.length,compliant:r.length===0&&i.length===0}}async function pe({provider:t="gemini",apiKey:n="",baseUrl:s="",model:m="",systemPrompt:e,userPrompt:v,timeoutMs:r=35e3,fetchImpl:i=globalThis.fetch}){if(typeof i!="function")throw new Error("当前环境不支持网络请求");const o=String(n||"").trim(),b=async(y,u)=>{const f=typeof AbortController=="function"?new AbortController:null,E=f?setTimeout(()=>f.abort(),r):null;try{return await i(y,f?{...u,signal:f.signal}:u)}catch(g){throw g?.name==="AbortError"?new Error(`模型接口请求超时（>${Math.round(r/1e3)}s），请检查网络或模型地址`):g}finally{E&&clearTimeout(E)}};if(t==="gemini"){if(!o)throw new Error("调用 Gemini API 需要填写您的临时 API Key（仅驻留内存）");const y=String(m||"gemini-2.5-flash").trim(),u=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(y)}:generateContent?key=${encodeURIComponent(o)}`,f=await b(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:e}]},contents:[{role:"user",parts:[{text:v}]}],generationConfig:{temperature:.2}})});if(!f.ok)throw new Error(`Gemini 接口返回 HTTP ${f.status}，请核对 Key 与模型名`);const g=((await f.json())?.candidates?.[0]?.content?.parts||[]).map(I=>I.text||"").join(`
`).trim();if(!g)throw new Error("Gemini 未返回有效文本内容");return{provider:"Gemini",model:y,text:g}}if(t==="openai_compat"){if(!o)throw new Error("调用 OpenAI 兼容接口需要填写临时 API Key");const y=String(s||"https://api.deepseek.com/v1").trim().replace(/\/+$/,""),u=String(m||"deepseek-chat").trim(),f=await b(`${y}/chat/completions`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${o}`},body:JSON.stringify({model:u,temperature:.2,messages:[{role:"system",content:e},{role:"user",content:v}]})});if(!f.ok)throw new Error(`兼容接口返回 HTTP ${f.status}，请核对 Base URL、模型与 Key`);const E=await f.json(),g=String(E?.choices?.[0]?.message?.content||"").trim();if(!g)throw new Error("模型未返回有效文本内容");return{provider:"OpenAI-Compat",model:u,text:g}}if(t==="ollama"){const y=String(s||"http://127.0.0.1:11434").trim().replace(/\/+$/,""),u=String(m||"qwen2.5:7b").trim(),f=await b(`${y}/api/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:u,stream:!1,messages:[{role:"system",content:e},{role:"user",content:v}]})});if(!f.ok)throw new Error(`本机 Ollama 返回 HTTP ${f.status}（请确认已启动 Ollama 并允许跨域）`);const E=await f.json(),g=String(E?.message?.content||"").trim();if(!g)throw new Error("Ollama 未返回有效文本内容");return{provider:"Local Ollama",model:u,text:g}}throw new Error("不支持的模型提供方类型")}function H(t){return!Array.isArray(t)||!t.length?'<tr><td colspan="7" class="empty-cell">暂无主动哨兵观察规则。</td></tr>':t.map(n=>{const s=n.status==="triggered"?A("已触发观察","warn"):n.status==="normal"?A("常规区间","ok"):n.status==="disabled"?A("已暂停","neutral"):A("数据暂缺","missing"),m=n._local?'<span class="badge badge-neutral">本机规则</span>':'<span class="badge badge-ok">云端守护</span>',e=n._local?`<button class="ctrl-btn btn-xs" type="button" data-sent-toggle="${h(n.id)}">${n.enabled?"暂停":"启用"}</button>
           <button class="ctrl-btn btn-xs btn-danger" type="button" data-sent-del="${h(n.id)}">删除</button>`:`<a class="ext-link-btn" href="${h(n.source_url||"#/tab/overview")}" ${String(n.source_url||"").startsWith("http")?'target="_blank" rel="noopener noreferrer"':""}>核验 &#8599;</a>`;return`
        <tr class="${n.triggered?"v10-row-triggered":""}">
          <td>${s}</td>
          <td class="sticky-col">
            <div class="cell-primary">${h(n.name)} ${m}</div>
            <div class="cell-code">${h(n.category||"综合")} · ${h(n.note||n.metric)}</div>
          </td>
          <td class="num"><strong>${h(n.actual_text||"—")}</strong></td>
          <td class="num"><span class="muted">${h(n.threshold_text||"—")}</span></td>
          <td>${h(n.as_of||"—")}</td>
          <td class="num" style="white-space:nowrap">${e}</td>
        </tr>`}).join("")}function G(t){const n=Array.isArray(t?.items)?t.items:[];return n.length?n.map(s=>{const m=s.highlights||{},e=[L(m.cn_temp)?`A股温度 ${Number(m.cn_temp).toFixed(1)}`:null,L(m.us_temp)?`美股温度 ${Number(m.us_temp).toFixed(1)}`:null,L(m.cn_10y)?`中债10Y ${Number(m.cn_10y).toFixed(3)}%`:null,L(m.us_10y)?`美债10Y ${Number(m.us_10y).toFixed(3)}%`:null,L(m.broad_5d_yi)?`宽基5日 ${ne(m.broad_5d_yi,1,"亿")}`:null,L(m.us_net_liq_t)?`美元净流动性 $${Number(m.us_net_liq_t).toFixed(2)}T`:null,L(m.triggered_count)?`哨兵触发 ${m.triggered_count} 项`:null].filter(Boolean),v=String(s.path||`./briefs/${s.week_id}.html`);return`
        <article class="v10-brief-card">
          <div class="v10-brief-top">
            <div>
              <span class="badge badge-ok">${h(s.week_id)}</span>
              <strong>${h(s.title||s.week_id)}</strong>
              <div class="cell-code">批次 ${h(s.batch_id||"—")} · 数据截至 ${h(s.as_of||"—")}</div>
            </div>
            <a class="ctrl-btn active" href="${h(v)}" target="_blank" rel="noopener noreferrer">打开静态周报 (支持打印/PDF) &#8599;</a>
          </div>
          <div class="v9-snap-strip">
            ${e.map(r=>`<span class="v9-snap-chip">${h(r)}</span>`).join("")}
          </div>
        </article>`}).join(""):'<div class="chart-empty" style="min-height:84px">暂无归档周报。每周六 08:30 (UTC+8) GitHub Actions 将自动生成并归档一期「全球资金周报」。</div>'}function K(t){const n=t?.facts||[];return n.length?n.map(s=>`<span class="v10-fact-chip" title="来源：${h(s.source)} · 日期：${h(s.asOf)}">
        <strong>[${h(s.id)}]</strong> ${h(s.label)}: <span>${h(s.valueText)}</span>
      </span>`).join(""):'<span class="muted">等待加载已核验快照...</span>'}function W(t,n="内置可核验引擎"){if(!t)return"";const s=t.verifiedCount>0&&t.unknownIds.length===0?A(`已核验引用 ${t.verifiedCount} 项 [D#] · 幻觉引用 0`,"ok"):t.unknownIds.length>0?A(`发现未登记引用: ${t.unknownIds.join(",")}`,"warn"):A("未检测到 [D#] 数据编号引用","neutral"),m=t.adviceFlagCount===0?A("客观中立合规通过","ok"):A(`第三方模型输出含 ${t.adviceFlagCount} 处倾向性措辞，请独立核验`,"warn");return`
    <div class="v10-audit-bar">
      <span class="muted">生成通道：<strong>${h(n)}</strong></span>
      ${s}
      ${m}
    </div>`}function U(t){const n=String(t||"").split(/\r?\n/),s=[];for(const m of n){const e=m.trimEnd();if(!e.trim()){s.push('<div class="v10-md-sp"></div>');continue}let v=h(e).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\[(D\d+)\]/g,'<span class="v10-cite-pill">[$1]</span>');v.startsWith("### ")?s.push(`<h4 class="v10-md-h4">${v.slice(4)}</h4>`):v.startsWith("&gt; ")?s.push(`<div class="v10-md-quote">${v.slice(5)}</div>`):/^\s*-\s+/.test(e)?s.push(`<div class="v10-md-li">${v.replace(/^\s*-\s+/,"• ")}</div>`):s.push(`<p class="v10-md-p">${v}</p>`)}return s.join("")}function Q(t){if(!t||!Array.isArray(t.seats)||!t.seats.length)return"";const n=t.seats.map(s=>{const m=(s.points||[]).map(e=>`<li>${h(e).replace(/\[(D\d+)\]/g,'<span class="v10-cite-pill">[$1]</span>')}</li>`).join("");return`<article class="v18-ic-seat v18-seat-${h(s.id)}">
        <div class="v18-ic-head">
          <strong>${h(s.role)}</strong>
          <span class="badge badge-neutral">${h(s.badge)}</span>
        </div>
        <ul class="v18-ic-list">${m}</ul>
      </article>`}).join("");return`<div class="v18-ic-header">
    <strong>三席虚拟投委会联席辩论</strong>
    <span class="muted">议题：「${h(t.topic||"")}」 · 批次 ${h(t.batch_id||"—")} · 截至 ${h(t.trade_date||"—")}</span>
  </div>
  <div class="v18-ic-grid">${n}</div>`}function fe({getLatest:t,getCatalog:n,getRtQuotes:s}={}){if(!document.getElementById("sec-v10-sentinel"))return{activate:()=>{},reset:()=>{},redrawTheme:()=>{}};const e={loaded:!1,loading:!1,macro:null,positioning:null,institutions:null,sentinel:null,briefs:null,bookReport:null,localRules:v(),mode:"plain_explainer",includeWealth:!1,lastPacket:null,customByokRendered:!1};function v(){const a=le(j,[]);return Array.isArray(a)?a:[]}function r(){se(j,e.localRules)}function i(){return e.includeWealth&&ae({latest:t?.(),catalog:n?.(),rtQuotes:s?.()||{}})?.summary||null}function o(){const a=document.getElementById("v10-rule-metric");if(!a||a.options.length>0)return;for(const $ of D){const _=document.createElement("option");_.value=$.metric,_.textContent=`${$.label} (${$.unit})`,a.appendChild(_)}const l=D[0],d=document.getElementById("v10-rule-op"),p=document.getElementById("v10-rule-val");d&&(d.value=l.defaultOp),p&&(p.value=String(l.defaultVal))}function b(){o();const a=t?.(),l=(e.sentinel?.results||[]).map(k=>({...k,_local:!1})),p=re(e.localRules,a,e.macro,e.positioning).results.map(k=>({...k,_local:!0})),$=[...l,...p],_=$.filter(k=>k.triggered).length,S=$.filter(k=>k.enabled).length,N=$.filter(k=>k.status==="normal").length,P=document.getElementById("v10-sentinel-kpis");P&&(P.innerHTML=`
        <div class="v9-kpi-box">
          <span class="muted">当前已触发观察规则</span>
          <strong class="${_>0?"val-up":""}">${_} / ${S}</strong>
          <span class="muted">严格客观阈值 · 零情绪判断</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">云端定时守护规则</span>
          <strong>${l.length} 条</strong>
          <span class="muted">批次 ${h(e.sentinel?.batch_id||a?.batch_id||"—")}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">本机自定义规则</span>
          <strong>${p.length} 条</strong>
          <span class="muted">仅保存在当前浏览器</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">常规区间规则</span>
          <strong>${N} 条</strong>
          <span class="muted">截至 ${h(e.sentinel?.as_of||a?.meta?.trade_date||"—")}</span>
        </div>`);const O=document.getElementById("v10-sentinel-tbody");O&&(O.innerHTML=H($),O.querySelectorAll("[data-sent-toggle]").forEach(k=>{k.addEventListener("click",()=>{const R=k.dataset.sentToggle;e.localRules=e.localRules.map(F=>F.id===R?{...F,enabled:F.enabled===!1}:F),r(),b()})}),O.querySelectorAll("[data-sent-del]").forEach(k=>{k.addEventListener("click",()=>{const R=k.dataset.sentDel;e.localRules=e.localRules.filter(F=>F.id!==R),r(),b()})}))}function y(){const a=document.getElementById("v10-briefs-list"),l=document.getElementById("v10-briefs-badge"),d=e.briefs?.items?.length||0;l&&(l.className=`badge ${d>0?"badge-ok":"badge-neutral"}`,l.textContent=d>0?`已归档 ${d} 期`:"待首次归档"),a&&(a.innerHTML=G(e.briefs))}function u(){const a=document.getElementById("v19-bl-body");if(!a)return;const l=V({latest:t?.(),macro:e.macro,positioning:e.positioning,institutions:e.institutions});e.bookReport=l;const d=document.getElementById("v19-bl-badge");d&&l?.summary&&(d.textContent=`量化 ${l.summary.quantWeightPct}% · 框架 ${l.summary.frameworkWeightPct}%`,d.className=`badge ${l.summary.warnCount>=3?"badge-warn":"badge-ok"}`),a.innerHTML=oe(l)}function f(){const a=ce({latest:t?.(),macro:e.macro,positioning:e.positioning,sentinel:e.sentinel,wealthSummary:i(),institutions:e.institutions});e.lastPacket=a;const l=document.getElementById("v10-copilot-facts");return l&&(l.innerHTML=K(a)),a}function E(a,l,d=null){const p=e.lastPacket||f(),$=me(a,p),_=document.getElementById("v10-copilot-audit"),S=document.getElementById("v10-copilot-output");_&&(_.innerHTML=W($,l)),S&&(S.dataset.renderedOnce="1",S.innerHTML=d?Q(d):U(a))}function g(){const a=f();if(!a.facts.length)return;const l=document.getElementById("v10-copilot-input")?.value||"";if(e.customByokRendered=!1,e.mode==="ic_debate"){const d=Y(a,l);E(d.markdown,"V18 三席虚拟投委会引擎",d)}else E(de(e.mode,a,l),"内置零 Key 可核验引擎")}function I(){b(),y(),u();const a=f();document.getElementById("v10-copilot-output")&&!e.customByokRendered&&a.facts.length&&g()}document.getElementById("v10-rule-metric")?.addEventListener("change",a=>{const l=D.find($=>$.metric===a.target.value);if(!l)return;const d=document.getElementById("v10-rule-op"),p=document.getElementById("v10-rule-val");d&&(d.value=l.defaultOp),p&&(p.value=String(l.defaultVal))}),document.getElementById("v10-rule-form")?.addEventListener("submit",a=>{a.preventDefault();const l=document.getElementById("v10-rule-metric")?.value||"",d=D.find(S=>S.metric===l)||{label:l,unit:"",category:"自定义"},p=document.getElementById("v10-rule-op")?.value||"<=",$=Number(document.getElementById("v10-rule-val")?.value);if(!Number.isFinite($))return;const _=document.getElementById("v10-rule-name")?.value?.trim();e.localRules.push({id:`local_${Date.now()}_${Math.random().toString(36).slice(2,6)}`,name:_||`${d.label} ${p} ${$}${d.unit}`,category:d.category,metric:l,operator:p,threshold:$,unit:d.unit,enabled:!0,note:"本机自定义观察阈值（可导出同步至 config/sentinel_rules.json）",source_url:"#/tab/sentinel"}),r(),a.target.reset(),o(),b()}),document.getElementById("btn-v10-copy-brief")?.addEventListener("click",async()=>{const a=e.sentinel?.brief_text||"暂无已生成的哨兵简报文本。",l=document.getElementById("v10-sent-notice");try{navigator.clipboard?.writeText&&await navigator.clipboard.writeText(a),l&&(l.textContent="已复制当前主动哨兵事实简报至剪贴板。",l.classList.remove("hidden"))}catch{l&&(l.textContent=a,l.classList.remove("hidden"))}}),document.getElementById("btn-v10-copy-rules-json")?.addEventListener("click",async()=>{const l=[...(e.sentinel?.results||[]).map(({id:$,name:_,category:S,metric:N,operator:P,threshold:O,unit:k,enabled:R,note:F,source_url:z})=>({id:$,name:_,category:S,metric:N,operator:P,threshold:O,unit:k,enabled:R,note:F,source_url:z})),...e.localRules],d=JSON.stringify({schema_version:1,rules:l},null,2),p=document.getElementById("v10-sent-notice");try{navigator.clipboard?.writeText&&await navigator.clipboard.writeText(d),p&&(p.textContent=`已复制合并后的 ${l.length} 条规则 JSON，可直接粘贴至仓库 config/sentinel_rules.json 开启云端 Webhook 推送。`,p.classList.remove("hidden"))}catch{p&&(p.textContent="请检查浏览器剪贴板权限。",p.classList.remove("hidden"))}}),document.getElementById("sec-v19-book-lenses")?.addEventListener("click",a=>{const l=a.target.closest("[data-bl-debate]");if(!l||!e.bookReport)return;const d=(e.bookReport.lenses||[]).find($=>$.id===l.dataset.blDebate);if(!d)return;const p=document.getElementById("v10-copilot-input");p&&(p.value=d.debatePrompt),e.mode="ic_debate",document.querySelectorAll("[data-v10-mode]").forEach($=>$.classList.toggle("active",$.dataset.v10Mode==="ic_debate")),g(),document.getElementById("sec-v10-copilot")?.scrollIntoView({behavior:"smooth",block:"start"})}),document.querySelectorAll("[data-v10-mode]").forEach(a=>{a.addEventListener("click",()=>{e.mode=a.dataset.v10Mode,document.querySelectorAll("[data-v10-mode]").forEach(l=>l.classList.toggle("active",l.dataset.v10Mode===e.mode)),g()})}),document.getElementById("v10-copilot-include-wealth")?.addEventListener("change",a=>{e.includeWealth=!!a.target.checked,e.customByokRendered?f():g()}),document.getElementById("btn-v10-run-builtin")?.addEventListener("click",()=>{g()}),document.getElementById("btn-v10-copy-prompt")?.addEventListener("click",async()=>{const a=f(),l=document.getElementById("v10-copilot-input")?.value||"",{fullCopyPrompt:d}=q(e.mode,a,l),p=document.getElementById("v10-copilot-msg");try{navigator.clipboard?.writeText&&await navigator.clipboard.writeText(d),p&&(p.textContent=`已复制带 ${a.facts.length} 项已核验快照与防幻觉强引用协议的完整 Prompt（批次 ${a.batch_id}），可直接粘贴至任意外部 AI 对话框。`,p.classList.remove("hidden"))}catch{p&&(p.textContent="剪贴板写入失败，请手动允许权限。",p.classList.remove("hidden"))}}),document.getElementById("v10-byok-provider")?.addEventListener("change",a=>{const l=a.target.value,d=document.getElementById("v10-byok-base"),p=document.getElementById("v10-byok-model");l==="gemini"?(d&&(d.value="https://generativelanguage.googleapis.com"),p&&(p.value="gemini-2.5-flash")):l==="openai_compat"?(d&&(d.value="https://api.deepseek.com/v1"),p&&(p.value="deepseek-chat")):l==="ollama"&&(d&&(d.value="http://127.0.0.1:11434"),p&&(p.value="qwen2.5:7b"))}),document.getElementById("btn-v10-run-byok")?.addEventListener("click",async()=>{const a=document.getElementById("v10-copilot-msg"),l=document.getElementById("btn-v10-run-byok");try{l&&(l.disabled=!0),a&&(a.textContent="正在通过强引用协议调用自定义模型并等待返回...",a.classList.remove("hidden"));const d=f(),p=document.getElementById("v10-copilot-input")?.value||"",{systemPrompt:$,userPrompt:_}=q(e.mode,d,p),S=await pe({provider:document.getElementById("v10-byok-provider")?.value||"gemini",apiKey:document.getElementById("v10-byok-key")?.value||"",baseUrl:document.getElementById("v10-byok-base")?.value||"",model:document.getElementById("v10-byok-model")?.value||"",systemPrompt:$,userPrompt:_});e.customByokRendered=!0,E(S.text,`${S.provider} (${S.model})`),a&&(a.textContent=`模型 ${S.provider} (${S.model}) 回复已完成并自动通过引用审计（API Key 未保存至本地存储）。`,a.classList.remove("hidden"))}catch(d){a&&(a.textContent=d?.message||"自定义模型调用失败",a.classList.remove("hidden"))}finally{l&&(l.disabled=!1)}});let c=0;async function T(a=!1){if(e.loading)return;if(e.loaded&&!a){I();return}e.loading=!0;const l=++c;try{const[d,p,$,_,S]=await Promise.all([J().catch(()=>null),X().catch(()=>null),Z().catch(()=>null),ee().catch(()=>null),te().catch(()=>null)]);if(l!==c)return;e.macro=d,e.positioning=p,e.sentinel=$,e.briefs=_,e.institutions=S,e.loaded=!0,I()}finally{e.loading=!1}}function B(){c+=1,e.loaded=!1,e.macro=null,e.positioning=null,e.institutions=null,e.sentinel=null,e.briefs=null,e.bookReport=null}return{activate:T,reset:B,redrawTheme:()=>e.loaded&&I()}}{const t=document.querySelector("#panel-sentinel[data-deferred]");t&&(t.innerHTML=`<div class="panel-card anchor-sec" id="sec-v10-sentinel">
<div class="card-head wrap-head">
<div>
<h3>预警规则 <span class="badge badge-ok">客观阈值守护</span></h3>
<p class="card-sub">云端定时守护与本机自定义条件合一，触及阈值即可推送提醒，无需盯盘</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v10-copy-brief" type="button">复制哨兵简报</button>
<button class="ctrl-btn btn-xs" id="btn-v10-copy-rules-json" type="button">导出规则 JSON</button>
</div>
</div>
<div class="v9-kpi-grid" id="v10-sentinel-kpis"></div>
<div id="v10-sent-notice" class="v9-alert-banner v9-alert-ok hidden"></div>
<form class="v10-rule-form" id="v10-rule-form">
<label class="ind-param-field" style="flex:1.4;min-width:200px">
<span>监测指标</span>
<select class="ctrl-select" id="v10-rule-metric"></select>
</label>
<label class="ind-param-field" style="flex:0.5;min-width:90px">
<span>条件</span>
<select class="ctrl-select" id="v10-rule-op">
<option value="<=">&le; (低于等于)</option>
<option value=">=">&ge; (高于等于)</option>
<option value="<">&lt; (严格低于)</option>
<option value=">">&gt; (严格高于)</option>
</select>
</label>
<label class="ind-param-field" style="flex:0.6;min-width:110px">
<span>触发阈值</span>
<input class="num-input" id="v10-rule-val" type="number" step="0.01" required />
</label>
<label class="ind-param-field" style="flex:1.2;min-width:170px">
<span>规则名称 (留空自动生成)</span>
<input class="num-input" id="v10-rule-name" type="text" placeholder="如 纳指回撤达 15% 观察提醒" />
</label>
<button class="ctrl-btn active" type="submit" style="align-self:end">添加本机规则</button>
</form>
<div class="table-scroll">
<table class="market-table">
<thead>
<tr>
<th>状态</th>
<th class="sticky-col">观察规则与来源</th>
<th class="num">当前读数</th>
<th class="num">触发阈值</th>
<th>数据日期</th>
<th class="num">操作 / 核验</th>
</tr>
</thead>
<tbody id="v10-sentinel-tbody"></tbody>
</table>
</div>
<details class="v9-gist-details">
<summary>如何启用零成本云端 Webhook / Telegram 主动推送？（GitHub Actions Secrets 配置指南）</summary>
<div class="v9-gist-body">
<p class="muted" style="margin:0 0 6px;font-size:12px">1. 在 GitHub 仓库 <code>Settings → Secrets and variables → Actions</code> 中新增以下任一可选 Secret（不配置则默认静默运行，零成本）：</p>
<ul class="method-list" style="margin:0;font-size:12px">
<li><strong>飞书 / 钉钉 / 企业微信 / 通用 Webhook</strong>：配置 <code>SENTINEL_WEBHOOK_URL</code>，引擎会自动识别群机器人协议格式并附带官方数据源链接。</li>
<li><strong>Telegram Bot</strong>：同时配置 <code>TELEGRAM_BOT_TOKEN</code> 与 <code>TELEGRAM_CHAT_ID</code>。</li>
<li><strong>自定义云端规则</strong>：点击上方「导出规则 JSON」覆盖仓库 <code>config/sentinel_rules.json</code> 后提交，系统自带同日同规则去重，不会重复刷屏。</li>
</ul>
</div>
</details>
</div>
<div class="panel-card anchor-sec" id="sec-v10-briefs">
<div class="card-head wrap-head">
<div>
<h3>全球资金周报 <span class="badge badge-ok" id="v10-briefs-badge">加载中</span></h3>
<p class="card-sub">每周六自动归档独立静态周报，涵盖市场表现、资金流、利率与哨兵日志，支持直接打印 PDF</p>
</div>
</div>
<div class="v10-briefs-list" id="v10-briefs-list"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v19-book-lenses">
<div class="card-head wrap-head">
<div>
<h3>经典投资名著「规则化透镜」 <span class="badge badge-neutral" id="v19-bl-badge">按需校准</span></h3>
<p class="card-sub">将达利欧、马克斯、辜朝明、巴菲特四大框架编译为实时硬指标，清晰界定量化与框架权重</p>
</div>
</div>
<div id="v19-bl-body"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v10-copilot">
<div class="card-head wrap-head">
<div>
<h3>可核验投研副驾驶与三席投委会 <span class="badge badge-ok">强引用防幻觉</span></h3>
<p class="card-sub">基于当前实时快照编号 <code>[D#]</code> 生成确定性解读与三席辩论，可选直连自备 API Key 或本机 Ollama</p>
</div>
</div>
<div class="v10-facts-box">
<div class="muted" style="font-size:11.5px;margin-bottom:6px"><strong>当前注入的已核验事实编号（每项均带真实日期与来源，悬停查看）：</strong></div>
<div class="v10-facts-wrap" id="v10-copilot-facts"></div>
</div>
<div class="toolbar" style="margin:10px 0">
<button class="ctrl-btn active" data-v10-mode="plain_explainer" type="button">宏观与债市大白话翻译器</button>
<button class="ctrl-btn" data-v10-mode="devils_advocate" type="button">魔鬼代言人 (5条反方风险)</button>
<button class="ctrl-btn" data-v10-mode="filing_checklist" type="button">官方公告与尽调核对清单</button>
<button class="ctrl-btn" data-v10-mode="ic_debate" type="button">三席虚拟投委会辩论 (V18)</button>
</div>
<div class="v10-copilot-inputs">
<textarea class="v9-textarea" id="v10-copilot-input" rows="2" placeholder="可选输入你的具体疑问、拟审讯的配置比例思路（如 30%股+50%短债+20%长债）或代码（如 510300 / NVDA），留空则直接基于今日快照展开..."></textarea>
<div class="toolbar" style="justify-content:space-between;margin-top:8px">
<label class="v10-check-label">
<input type="checkbox" id="v10-copilot-include-wealth" />
<span>允许引用本机 V9.0 账本大类比例 X-Ray（仅结构占比，不含金额明细）</span>
</label>
<div class="toolbar">
<button class="ctrl-btn active" id="btn-v10-run-builtin" type="button">内置零 Key 引擎即时生成</button>
<button class="ctrl-btn" id="btn-v10-copy-prompt" type="button">复制防幻觉 Prompt 到外部 AI</button>
</div>
</div>
</div>
<details class="v9-gist-details" style="margin-bottom:10px">
<summary>可选高级：直连自备 API Key（BYOK: Gemini / DeepSeek / OpenAI 兼容）或本机私密 Ollama</summary>
<div class="v9-gist-body">
<p class="muted" style="margin:0 0 8px;font-size:12px">隐私与安全承诺：所有 API Key 仅驻留当前页面内存，绝不写入 localStorage 也不经由任何第三方中转服务器；生成结果会自动执行 <code>[D#]</code> 引用与中立合规审计。</p>
<div class="v9-vault-controls">
<label class="ind-param-field" style="flex:0.8;min-width:150px">
<span>模型提供方</span>
<select class="ctrl-select" id="v10-byok-provider">
<option value="gemini">Google Gemini API</option>
<option value="openai_compat">OpenAI 兼容 (DeepSeek / 硅基等)</option>
<option value="ollama">本机 Ollama (100% 离线私密)</option>
</select>
</label>
<label class="ind-param-field" style="flex:1.1;min-width:180px">
<span>Base URL (Gemini 留默认)</span>
<input class="num-input" id="v10-byok-base" type="url" value="https://generativelanguage.googleapis.com" />
</label>
<label class="ind-param-field" style="flex:0.8;min-width:140px">
<span>模型名</span>
<input class="num-input" id="v10-byok-model" type="text" value="gemini-2.5-flash" />
</label>
<label class="ind-param-field" style="flex:1;min-width:170px">
<span>临时 API Key (Ollama 可留空)</span>
<input class="num-input" id="v10-byok-key" type="password" autocomplete="off" placeholder="仅驻留内存，刷新销毁" />
</label>
<button class="ctrl-btn active" id="btn-v10-run-byok" type="button" style="align-self:end">调用自定义模型生成</button>
</div>
</div>
</details>
<div id="v10-copilot-msg" class="v9-alert-banner v9-alert-ok hidden"></div>
<div id="v10-copilot-audit"></div>
<div class="v10-output-box" id="v10-copilot-output"></div>
</div>`,t.removeAttribute("data-deferred"))}export{G as buildBriefArchiveHtml,W as buildCopilotAuditHtml,K as buildCopilotFactsChipsHtml,Q as buildIcDebateHtml,H as buildSentinelRulesHtml,fe as initSentinelCopilotView,U as renderSafeBriefMarkdown};
