import"./studio-panel-styles-ByW8jswg.js";import{o as J}from"../main-Bz94ZD1g.js";import{e as h,y as X,D as Z,H as ee,I as te,E as ne,c as F,i as R,f as le}from"./opening-BU0Lesbd.js";import{l as se,s as ae}from"./wealthOs-BLBSime9.js";import{l as oe}from"./wealthContext-BqHlPk78.js";import{e as D,b as ie}from"./bookLenses-B7N03DoT.js";const M="gfr_sentinel_rules_v1",j=[{metric:"temperatures.CN.score",label:"A股 5因子温度 (510300)",unit:"分",category:"市场温度",defaultOp:"<=",defaultVal:25},{metric:"temperatures.US.score",label:"美股 5因子温度 (SPY)",unit:"分",category:"市场温度",defaultOp:">=",defaultVal:80},{metric:"temperatures.HK.score",label:"港股 5因子温度 (HSI)",unit:"分",category:"市场温度",defaultOp:"<=",defaultVal:25},{metric:"bonds.cn_10y",label:"中债 10Y 收益率",unit:"%",category:"利率曲线",defaultOp:"<=",defaultVal:1.6},{metric:"bonds.us_10y",label:"美债 10Y 收益率",unit:"%",category:"利率曲线",defaultOp:">=",defaultVal:4.5},{metric:"bonds.us_cn_10y_bp",label:"中美 10Y 利差",unit:"bp",category:"利率曲线",defaultOp:">=",defaultVal:300},{metric:"overview.cn_etf_total_net_flow_yi",label:"A股8只宽基单日净申赎",unit:"亿元",category:"资金流向",defaultOp:">=",defaultVal:50},{metric:"overview.cn_etf_broad_5d_yi",label:"A股8只宽基5日净申赎",unit:"亿元",category:"资金流向",defaultOp:">=",defaultVal:100},{metric:"southbound.sum_5d_yi_hkd",label:"港股通南向5日净买额",unit:"亿港元",category:"资金流向",defaultOp:">=",defaultVal:100},{metric:"macro.us_net_liq_delta_4w_b",label:"美元净流动性4周变动",unit:"B",category:"宏观水龙头",defaultOp:"<=",defaultVal:-100},{metric:"macro.us_real_10y",label:"美国 10Y 实际利率 (TIPS)",unit:"%",category:"宏观水龙头",defaultOp:">=",defaultVal:2.5},{metric:"macro.cn_m1_m2_gap",label:"中国 M1−M2 剪刀差",unit:"pp",category:"宏观水龙头",defaultOp:">=",defaultVal:0},{metric:"positioning.cot.GOLD.pct_3y",label:"CFTC 黄金净持仓3年分位",unit:"%",category:"机构持仓",defaultOp:">=",defaultVal:85},{metric:"positioning.cot.SPX.pct_3y",label:"CFTC 标普净持仓3年分位",unit:"%",category:"机构持仓",defaultOp:"<=",defaultVal:15},{metric:"symbol.QQQ.drawdown_52w_pct",label:"纳指 QQQ 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-15},{metric:"symbol.510300.drawdown_52w_pct",label:"沪深300ETF 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-20},{metric:"symbol.GLD.drawdown_52w_pct",label:"黄金 GLD 52周回撤",unit:"%",category:"价格回撤",defaultOp:"<=",defaultVal:-10}];function x(e){return e!=null&&e!==""&&typeof e!="boolean"&&Number.isFinite(Number(e))?Number(e):null}function B(e,n=""){const l=x(e);return l===null?"—":n==="bp"?`${l>0?"+":""}${Math.round(l)} bp`:n==="亿元"||n==="亿港元"?`${l>0?"+":""}${l.toFixed(2)} ${n}`:n==="B"?`${l>0?"+":""}${l.toFixed(1)} B`:n==="%"?`${Math.abs(l)<10?l.toFixed(3):l.toFixed(1)}%`:n==="分"?`${l.toFixed(1)} 分`:n==="pp"?`${l>0?"+":""}${l.toFixed(2)} pp`:`${l.toFixed(2)}${n?` ${n}`:""}`}function q(e,n,l=null,p=null){const t=n||{},f=l||{},c=p||{};if(e.startsWith("temperatures.")&&e.endsWith(".score")){const i=e.split(".")[1],o=t.temperatures?.[i];return{value:x(o?.score),asOf:o?.as_of||null}}if(e==="bonds.cn_10y"){const i=(t.bonds?.cn_curve||[]).find(o=>o.tenor==="10Y");return{value:x(i?.yield),asOf:i?.as_of||null}}if(e==="bonds.us_10y"){const i=(t.bonds?.us_curve||[]).find(o=>o.tenor==="10Y");return{value:x(i?.yield),asOf:i?.as_of||null}}if(e==="bonds.us_cn_10y_bp"){const i=t.bonds?.spreads||{};return{value:x(i.us_cn_10y_bp),asOf:i.spread_date||null}}if(e==="overview.cn_etf_total_net_flow_yi"){const i=t.meta?.sources?.cn_etf||{};return{value:x(t.overview?.cn_etf_total_net_flow_yi),asOf:i.flow_as_of||i.as_of||null}}if(e==="overview.cn_etf_broad_5d_yi"){const i=(t.cn_etfs||[]).filter(o=>o?.is_broad);return i.length===8&&i.every(o=>x(o.flow_5d_yi)!==null)?{value:Number(i.reduce((b,_)=>b+Number(_.flow_5d_yi),0).toFixed(2)),asOf:i[0]?.flow_as_of||null}:{value:null,asOf:null}}if(e==="southbound.sum_5d_yi_hkd")return{value:x(t.southbound?.sum_5d_yi_hkd),asOf:t.southbound?.as_of||null};if(e==="macro.us_net_liq_delta_4w_b"){const i=f.series?.us_net_liquidity?.latest||{};return{value:x(i.delta_4w_b),asOf:i.date||null}}if(e==="macro.us_real_10y"){const i=f.series?.us_real_yields?.latest||{};return{value:x(i.real_10y),asOf:i.date||null}}if(e==="macro.cn_m1_m2_gap"){const i=f.series?.cn_money_supply?.latest||{};return{value:x(i.m1_m2_gap),asOf:i.date||null}}if(e.startsWith("positioning.cot.")&&e.endsWith(".pct_3y")){const i=e.split(".")[2]?.toUpperCase(),o=(c.cot?.contracts||[]).find(_=>String(_.id||"").toUpperCase()===i),b=o?.latest||{};return{value:x(b.percentile_3y??o?.pct_3y),asOf:b.date||o?.as_of||null}}if(e.startsWith("symbol.")){const[,i,o]=e.split("."),_=[...t.global_markets||[],...t.cn_etfs||[]].find(u=>String(u.id)===i);return{value:x(_?.[o]),asOf:_?.as_of||null}}return{value:null,asOf:null}}function re(e,n,l){return n==="<="?e<=l:n==="<"?e<l:n===">="?e>=l:n===">"?e>l:n==="=="?Math.abs(e-l)<1e-9:!1}function ce(e,n,l=null,p=null){const t=[];let f=0,c=0,i=0;for(let o=0;o<(e||[]).length;o++){const b=e[o]||{},_=b.enabled!==!1,u=b.unit||"",v=x(b.threshold),E=["<=","<",">=",">","=="].includes(b.operator)?b.operator:"<=";if(!_){t.push({...b,enabled:!1,actual:null,actual_text:"已暂停",threshold_text:`${E} ${B(v,u)}`,as_of:null,triggered:!1,status:"disabled"});continue}const{value:g,asOf:I}=q(String(b.metric||""),n,l,p);let d="nodata",w=!1;g!==null&&v!==null?(w=re(g,E,v),d=w?"triggered":"normal",w?f+=1:c+=1):i+=1,t.push({...b,enabled:!0,actual:g,actual_text:B(g,u),threshold_text:`${E} ${B(v,u)}`,as_of:I,triggered:w,status:d})}return{summary:{total_rules:t.length,enabled_rules:t.filter(o=>o.enabled).length,triggered_count:f,normal_count:c,nodata_count:i},results:t}}function de({latest:e,macro:n=null,positioning:l=null,sentinel:p=null,wealthSummary:t=null,institutions:f=null}={}){const c=e||{},i=c.batch_id||"—",o=c.meta?.trade_date||"—",b=[];let _=1;const u=($,C,k,O,N)=>{b.push({id:`D${_++}`,key:N,label:$,valueText:C,asOf:k||o,source:O})},v=c.temperatures?.CN;x(v?.score)!==null&&u("A股5因子位置温度 (510300)",`${Number(v.score).toFixed(1)}/100 (${v.zone_label||""})`,v.as_of,"上交所/5Y日线","cn_temp");const E=c.temperatures?.US;x(E?.score)!==null&&u("美股5因子位置温度 (SPY)",`${Number(E.score).toFixed(1)}/100 (${E.zone_label||""})`,E.as_of,"NYSE/5Y日线","us_temp");const g=c.temperatures?.HK;x(g?.score)!==null&&u("港股5因子位置温度 (HSI)",`${Number(g.score).toFixed(1)}/100 (${g.zone_label||""})`,g.as_of,"恒生指数/5Y日线","hk_temp");const I=(c.bonds?.cn_curve||[]).find($=>$.tenor==="10Y");x(I?.yield)!==null&&u("中债10年期国债收益率",`${Number(I.yield).toFixed(3)}% (日变动 ${B(I.change_bp,"bp")})`,I.as_of,"中债估值中心","cn_10y");const d=(c.bonds?.us_curve||[]).find($=>$.tenor==="10Y");x(d?.yield)!==null&&u("美债10年期国债收益率",`${Number(d.yield).toFixed(3)}% (日变动 ${B(d.change_bp,"bp")})`,d.as_of,"美国财政部","us_10y");const w=c.bonds?.spreads||{};x(w.us_cn_10y_bp)!==null&&u("中美10Y国债利差",`${B(w.us_cn_10y_bp,"bp")}`,w.spread_date,"同日曲线差值","us_cn_spread");const A=q("overview.cn_etf_broad_5d_yi",c);A.value!==null?u("A股8只宽基ETF 5日净申赎",B(A.value,"亿元"),A.asOf,"上交所/深交所份额×NAV","broad_5d"):x(c.overview?.cn_etf_total_net_flow_yi)!==null&&u("A股8只宽基ETF 单日净申赎",B(c.overview.cn_etf_total_net_flow_yi,"亿元"),c.meta?.sources?.cn_etf?.flow_as_of,"上交所/深交所份额×NAV","broad_1d"),x(c.southbound?.sum_5d_yi_hkd)!==null&&u("港股通南向5日累计净买额",B(c.southbound.sum_5d_yi_hkd,"亿港元"),c.southbound.as_of,"港交所/沪深交易所","southbound_5d");const a=n?.series?.us_net_liquidity?.latest;x(a?.net_liq_t)!==null&&u("美元净流动性 (SOMA−TGA−RRP)",`$${Number(a.net_liq_t).toFixed(3)}T (4周 ${B(a.delta_4w_b,"B")})`,a.date,"纽约联储+美国财政部","us_net_liq");const s=n?.series?.us_real_yields?.latest;x(s?.real_10y)!==null&&u("美国10Y TIPS实际利率",`${Number(s.real_10y).toFixed(2)}% (通胀预期 ${x(s.breakeven_10y)?.toFixed(2)??"—"}%)`,s.date,"美国财政部TIPS","us_real_10y");const r=n?.series?.cn_money_supply?.latest;x(r?.m1_m2_gap)!==null&&u("中国 M1−M2 剪刀差",B(r.m1_m2_gap,"pp"),r.date,"中国人民银行","cn_m1_m2");const m=(l?.cot?.contracts||[]).find($=>$.id==="GOLD");x(m?.latest?.percentile_3y)!==null&&u("CFTC 黄金机构净持仓3年分位",`${Number(m.latest.percentile_3y).toFixed(1)}% (${m.latest.zone_label||""})`,m.latest.date,"CFTC官方周报","cot_gold");const y=c.qdii_monitor?.items||[];if(y.length){const $=[...y].filter(C=>x(C.premium_pct)!==null).sort((C,k)=>Number(k.premium_pct)-Number(C.premium_pct))[0];$&&u(`跨境QDII最高折溢价 (${$.id})`,`${B($.premium_pct,"%")} (${$.status_label||""})`,$.nav_as_of,"东方财富官方NAV比对","qdii_max_prem")}if(p?.summary&&Number.isFinite(Number(p.summary.triggered_count))&&u("主动哨兵触发状态",`${p.summary.triggered_count}/${p.summary.enabled_rules} 条触发`,p.as_of,"主动哨兵引擎","sentinel"),t&&x(t.totalMarketValueCny)>0&&u("本机账本资产结构 X-Ray (仅比例)",`权益 ${Number(t.equityPct||0).toFixed(1)}% / 固收 ${Number(t.bondPct||0).toFixed(1)}% / 黄金 ${Number(t.goldPct||0).toFixed(1)}% (单标的最高 ${Number(t.topAssetPct||0).toFixed(1)}%)`,o,"本机 V9.0 隐私账本","local_xray"),e||n){const $=D({latest:e,macro:n,positioning:l,institutions:f});$?.summary?.compactLine&&u("四大名著规则透镜实测",$.summary.compactLine,o,"V19.3 名著量化规则引擎","book_lenses")}return{batch_id:i,trade_date:o,facts:b}}function T(e,n){return(e?.facts||[]).find(l=>l.key===n)||null}function ue(e,n,l=""){if(!(n?.facts||[]).length)return"当前尚未加载有效市场快照，请等待顶部数据同步完成后再试。";const t=String(l||"").trim(),f=T(n,"cn_temp"),c=T(n,"us_temp"),i=T(n,"hk_temp"),o=T(n,"cn_10y"),b=T(n,"us_10y"),_=T(n,"us_cn_spread"),u=T(n,"broad_5d")||T(n,"broad_1d"),v=T(n,"us_net_liq"),E=T(n,"us_real_10y"),g=T(n,"cot_gold");T(n,"qdii_max_prem");const I=T(n,"local_xray"),d=a=>a?`[${a.id}]`:"";if(e==="ic_debate")return V(n,l).markdown;if(e==="plain_explainer")return[`### 宏观与债市（截至 ${n.trade_date}）`,t?`> 结合您的提问焦点：「${t}」`:"","","1. **为什么国债收益率数字看着不高，债基的净值却会波动？**",o?`   当前中国 10 年期国债收益率为 ${o.valueText} ${d(o)}（截至 ${o.asOf}）。可以把它理解成“全市场无风险借条的统一利息标尺”：当银行存款和新发国债利率走低时，手里早已锁定的高息老债券就更值钱，二级市场价格上涨；反之若利率回升，老债券票面价格会承压，且剩余期限越长（久期越大），同等利率波动带来的价格起伏越明显。`:"   当前中债收益率曲线数据暂缺，待同步后展示最新期限结构。","","2. **中美利差和全球流动性水龙头现在处于什么位置？**",b&&_?`   美国 10 年期国债收益率目前在 ${b.valueText} ${d(b)}，中美 10Y 利差为 ${_.valueText} ${d(_)}。这意味着美元端无风险票息仍显著高于人民币端，汇率与跨境套息成本会放大未锁汇海外资产的本币波动。`+(v?` 同时，美元净流动性水龙头（美联储持债减去财政部存款和逆回购）最新读数为 ${v.valueText} ${d(v)}，决定全球风险资产的宏观水位。`:""):"   美债与跨境利差数据待补齐。","","3. **股市位置温度与真金白银的申赎流向怎么看？**",[f?`A 股核心 5 因子位置温度 ${f.valueText} ${d(f)}`:null,c?`美股大盘温度 ${c.valueText} ${d(c)}`:null,i?`港股大盘温度 ${i.valueText} ${d(i)}`:null].filter(Boolean).join("，")+(u?`；资金层面，A 股 8 只宽基 ETF 近期净申赎为 ${u.valueText} ${d(u)}（按交易所官方份额变化乘以单位净值测算）。温度计只刻画价格在近 1–3 年历史区间里的相对位置，不代表未来涨跌方向。`:"。"),"","> 客观边界说明：以上全部引用当前快照核验数值，仅作金融机制科普与数据翻译，不构成任何投资或买卖建议。"].filter(s=>s!==void 0).join(`
`);if(e==="devils_advocate")return[`### 魔鬼代言人：基于当前真实数据的 5 条客观反方风险审讯（批次 ${n.batch_id}）`,t?`> 审讯对象：「${t}」`:"> 审讯对象：跨市场股 / 债 / 黄金均衡配置框架",I?`> 已结合本机隐私账本比例（仅结构占比）：${I.valueText} ${d(I)}`:"","",`1. **久期与利率反弹回本周期风险** ${d(o)}`,o?`   当前中债 10Y 仅 ${o.valueText} ${d(o)}，静态票息安全垫相对薄。若未来通胀或财政发债引发收益率上行 50bp，长久期利率债（10Y–30Y）的资本利得回撤往往需要数年静态票息才能抹平（可在「研究与回测 → 债券久期凸性模拟器」核验精确回本月份）。`:"   利率处于低位时，长久期债券的凸性保护不足以抵消剧烈利率上行带来的资本利得回撤。","",`2. **汇率敞口与中美高利差的反噬风险** ${d(_)} ${d(b)}`,_?`   当前中美 10Y 利差达 ${_.valueText} ${d(_)}，美国 10Y 名义收益率 ${b?.valueText||"—"} ${d(b)}`+(E?`、TIPS 实际利率 ${E.valueText} ${d(E)}`:"")+"。若美元周期见顶或人民币阶段性升值，未对冲汇率的海外资产可能出现「美元资产涨、折合人民币收益被汇率吞噬」的乘数损耗。":"   跨币种资产同时承担底层价格波动与汇兑损益双重风险。","",`3. **风险预算高度集中于权益的「伪分散」陷阱** ${d(f)} ${d(c)}`,`   即便资金上采用「高比例债券 + 低比例股票」，由于权益波动率通常是短债的 5–10 倍，真实风险贡献（CRC）往往超过 80% 仍由股票主导。当前美股温度 ${c?.valueText||"—"} ${d(c)}、A 股温度 ${f?.valueText||"—"} ${d(f)}，若遭遇跨市场流动性冲击（股债同跌），表面低股比未必能平滑账面波动。`,"",`4. **拥挤交易、QDII 溢价与流动性摩擦** ${d(g)} ${d(u)}`,(g?`   CFTC 黄金机构净持仓 3 年分位位于 ${g.valueText} ${d(g)}，`:"")+(u?`A 股宽基 ETF 申赎为 ${u.valueText} ${d(u)}，`:"")+"而跨境 QDII ETF 在外汇额度受限时常出现高额二级市场溢价（远高于 T-1 净值），盲目追高溢价或忽视 7 天内 1.50% 短期赎回费都会直接侵蚀真实复利。","",`5. **历史相关性失效与极端尾部压力** ${d(v)}`,v?`   美元净流动性最新为 ${v.valueText} ${d(v)}。历史数据显示在 2022 年激进加息等「股债双杀」阶段，常规负相关假设可能短时失效；建议对照个人投资宪章（IPS）中的应急现金垫底线与最大单标的集中度护栏做纪律核对。`:"   股债负相关并非恒定不变，高通胀与流动性收缩阶段可能出现股债同跌，需留足独立应急流动垫。","","> 以上 5 条均为客观数学与历史机制反方压力检查点，不构成买卖决策意见。"].filter(s=>s!==void 0).join(`
`);const w=t||"拟核验的宽基/行业 ETF 或个股";return[`### 官方公告与权威数据尽调核对清单（批次 ${n.batch_id} · 截至 ${n.trade_date}）`,`> 核验主题：「${w}」`,"",`1. **宏观与资金背景对齐** ${d(f)} ${d(c)} ${d(o)} ${d(b)}`,`   - 核对当日市场基准位置：A 股温度 ${f?.valueText||"—"} ${d(f)}，美股温度 ${c?.valueText||"—"} ${d(c)}，中债 10Y ${o?.valueText||"—"} ${d(o)}，美债 10Y ${b?.valueText||"—"} ${d(b)}。`,u?`   - 核对宽基资金流背景：A 股 8 只宽基 ETF 净申赎 ${u.valueText} ${d(u)}。`:"","","2. **官方原始披露核验通道**","   - **A 股 / 境内基金**：登录上交所 / 深交所 ETF 份额规模页面与巨潮资讯网（CNINFO），核对招募说明书中的管理费、托管费、销售服务费与赎回费阶梯（重点确认 <7 天 1.50% 与 30 天 / 365 天免赎回费节点）。","   - **港股标的**：登录港交所披露易（HKEXnews），核对最新年报/中报派息记录、红利税口径及联交所南向持股比例变化。","   - **美股 / 跨境 ETF**：登录 SEC EDGAR 检索最新 10-K / 10-Q / N-CSR 或 13F 季度机构持仓，核对费用率（Expense Ratio）、追踪误差与资产规模（AUM）。","","3. **核心财务与结构风险核查 4 要素**","   - 现金流质量：经营性现金流净额是否持续覆盖净利润与资本开支（ETF 则核对跟踪偏离度与折溢价率）。","   - 费用与税务损耗：长期持有复利中，A 类 vs C 类年化销售服务费差异及股息预扣税影响。","   - 份额异常变动：若单日份额变动超 20%，核对是否存在折算/拆分或机构集中申赎。",`   - 纪律匹配度：对照本机 V9.0 个人投资宪章（IPS）检查是否突破单一标的集中度上限${I?`（当前账本状态：${I.valueText} ${d(I)}）`:""}。`,"","> 注：本清单用于引导查阅交易所与监管机构原始公告，严禁以二级解读替代法定文件。"].filter(Boolean).join(`
`)}function V(e,n=""){e?.facts;const l=String(n||"").trim()||"当前跨市场股债金配置与宏观水位评估",p=T(e,"cn_temp"),t=T(e,"us_temp"),f=T(e,"hk_temp"),c=T(e,"cn_10y"),i=T(e,"us_10y"),o=T(e,"us_cn_spread"),b=T(e,"broad_5d")||T(e,"broad_1d"),_=T(e,"us_net_liq"),u=T(e,"us_real_10y"),v=T(e,"cn_m1_m2"),E=T(e,"cot_gold"),g=T(e,"qdii_max_prem"),I=T(e,"local_xray"),d=T(e,"book_lenses"),w=s=>s?`[${s.id}]`:"",A=[{id:"macro",role:"席位 A · 宏观水龙头视角",badge:"流动性与利率锚",points:[_?`全球美元净流动性水位最新为 ${_.valueText} ${w(_)}，配合美国 10Y TIPS 实际利率 ${u?`${u.valueText} ${w(u)}`:"待同步"}，共同锚定海外风险资产估值中枢。`:"海外美元净流动性与 TIPS 实际利率构成全球权益与黄金的宏观定价锚。",i&&c?`中美利率周期显著分化：美债 10Y ${i.valueText} ${w(i)} vs 中债 10Y ${c.valueText} ${w(c)}，中美 10Y 利差达 ${o?`${o.valueText} ${w(o)}`:"高位"}；国内 M1−M2 剪刀差 ${v?`${v.valueText} ${w(v)}`:"观察中"}。`:"跨市场利率剪刀差决定跨境资金套息与国内固收定价节奏。",b?`资金流层面，A 股宽基 ETF 近期净申赎 ${b.valueText} ${w(b)}，CFTC 黄金机构净持仓 3 年分位 ${E?`${E.valueText} ${w(E)}`:"跟踪中"}。`:"宽基 ETF 官方份额申赎与 CFTC 期货持仓可交叉印证机构资金流向。",...d?[`名著周期框架实盘对照（达利欧/辜朝明）：${d.valueText} ${w(d)}。`]:[]]},{id:"risk",role:"席位 B · 魔鬼反方与风控席",badge:"尾部压力与隐性摩擦",points:[g?`跨境溢价摩擦警报：当前监测到跨境 QDII 最高溢价 ${g.valueText} ${w(g)}，二级市场显著偏离官方 NAV 时盲目追高将承担溢价均值回归损耗。`:"跨境 QDII 额度受限时易出现高溢价，需优先核验官方 NAV 折溢价率。",c?`长债久期反弹压力：中债 10Y 处于 ${c.valueText} ${w(c)}，静态票息缓冲偏薄；若遇利率上行冲击，10Y–30Y 长债价格回撤需要较长票息回本周期。`:"低利率环境下长久期债券的利率反弹回撤弹性需重点压力测试。",t&&p?`权益风险集中度与相关性失效：美股温度 ${t.valueText} ${w(t)}、A 股温度 ${p.valueText} ${w(p)}、港股温度 ${f?`${f.valueText} ${w(f)}`:"—"}。即便名义股比偏低，高波动权益仍主导组合 70%+ 风险贡献，滞胀环境下股债可能阶段性同跌。`:"须警惕名义权重分散但风险贡献（CRC）高度集中于单一权益资产的假象。"]},{id:"charter",role:"席位 C · 个人宪章与执行纪律席",badge:"IPS 护栏与费率核对",points:[I?`本机账本结构核对：${I.valueText} ${w(I)}，建议逐项对照个人自设 IPS 权益上限、固收底线、单一标的集中度及应急现金垫要求。`:"想对照自己的比例，可以先在“我的资产”记录交易，再勾选使用本机账本的资产比例。","发薪日与再平衡纪律：优先通过 V14.0 免卖单 KKT 路由用新增现金填平低配大类（卖出摩擦 ¥0），高溢价标的触发熔断时暂存短债/现金安全垫，避开公募 <7 天 1.50% 短期惩罚费。","想继续核对，可以去“条件筛选”看历史表现，在“我的资产”模拟压力情景，并把想法保存到日记。"]}],a=[`### 三席虚拟投委会联席辩论（批次 ${e?.batch_id||"—"} · 截至 ${e?.trade_date||"—"}）`,`> 议题焦点：「${l}」 · 全部结论强制绑定真实 [D#] 数据编号，零预测、非投资建议`,"",...A.flatMap(s=>[`### ${s.role}（${s.badge}）`,...s.points.map(r=>`- ${r}`),""]),"> 合规声明：三席视角分别从宏观流动性、尾部风控与个人纪律框架做客观事实对照，不构成具体买卖或仓位指令。"].join(`
`);return{batch_id:e?.batch_id||"—",trade_date:e?.trade_date||"—",topic:l,seats:A,markdown:a}}function Y(e,n,l=""){const p=(n?.facts||[]).map(i=>`- [${i.id}] ${i.label}: ${i.valueText} (截至 ${i.asOf}, 来源: ${i.source})`).join(`
`),f=["你是 Global Flow Radar 的可核验投研副驾驶。必须严格遵守以下硬性红线：","1. 【强引用防幻觉】任何引用的具体数值必须严格来自下方数据快照，并在对应句子末尾标注引用编号（如 [D1]、[D3]）；严禁编造或推测未提供的数据，缺失项必须写「数据缺失」。","2. 【绝对中立合规】严禁给出买卖意见、目标价预测、仓位操作指引或情绪化结论；仅呈现客观事实、数学机制与风险检查点。","3. 【结构清晰】使用简洁中文分点作答，末尾附一句免责提示。",{plain_explainer:"任务：将下方已核验数据用通俗易懂、连只存银行的家人也能理解的中文客观原理解读出来，分 3-4 条说明利率、流动性与市场位置机制。",devils_advocate:"任务：扮演客观冷静的「魔鬼代言人」，针对用户的思路和当前已核验数据，列出 5 条最尖锐的客观反方风险（涵盖久期、汇率、风险集中度、费率/溢价、极端流动性冲击）。",filing_checklist:"任务：围绕用户输入的代码或主题，生成一份面向交易所/SEC EDGAR/巨潮/披露易原始文件的客观尽调核验清单，列明需要核查的费率、现金流、分红与折溢价字段。",ic_debate:"任务：扮演三席虚拟投委会（席位A 宏观水龙头 / 席位B 魔鬼反方与风控 / 席位C 个人IPS宪章与纪律核查），分三栏客观交叉辩论，每句引用必须带 [D#] 编号，严禁给出买卖建议。"}[e]||"任务：严格基于下方已核验数据做客观事实解读。"].join(`
`),c=[`【已封存实时数据快照 | batch_id: ${n?.batch_id||"—"} | 日期: ${n?.trade_date||"—"}】`,p||"（无可用数据）","","【用户补充问题 / 思路】",String(l||"").trim()||"请结合今日快照直接展开分析。"].join(`
`);return{systemPrompt:f,userPrompt:c,fullCopyPrompt:`${f}

${c}`}}const me=[["建","议买","入"].join(""),["建","议卖","出"].join(""),["强","烈推","荐"].join(""),["抄","底"].join(""),["逃","顶"].join(""),["全","仓杀","入"].join(""),["目","标价"].join("")];function pe(e,n){const l=new Set((n?.facts||[]).map(o=>o.id)),p=String(e||"").match(/\[D\d+\]/g)||[],t=[...new Set(p.map(o=>o.slice(1,-1)))],f=t.filter(o=>l.has(o)),c=t.filter(o=>!l.has(o)),i=me.filter(o=>String(e||"").includes(o));return{totalAvailableFacts:l.size,verifiedCount:f.length,verifiedIds:f,unknownIds:c,adviceFlagCount:i.length,compliant:c.length===0&&i.length===0}}async function fe({provider:e="gemini",apiKey:n="",baseUrl:l="",model:p="",systemPrompt:t,userPrompt:f,timeoutMs:c=35e3,fetchImpl:i=globalThis.fetch}){if(typeof i!="function")throw new Error("当前环境不支持网络请求");const o=String(n||"").trim(),b=async(_,u)=>{const v=typeof AbortController=="function"?new AbortController:null,E=v?setTimeout(()=>v.abort(),c):null;try{return await i(_,v?{...u,signal:v.signal}:u)}catch(g){throw g?.name==="AbortError"?new Error(`模型接口请求超时（>${Math.round(c/1e3)}s），请检查网络或模型地址`):g}finally{E&&clearTimeout(E)}};if(e==="gemini"){if(!o)throw new Error("调用 Gemini API 需要填写您的临时 API Key（仅驻留内存）");const _=String(p||"gemini-2.5-flash").trim(),u=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(_)}:generateContent?key=${encodeURIComponent(o)}`,v=await b(u,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:t}]},contents:[{role:"user",parts:[{text:f}]}],generationConfig:{temperature:.2}})});if(!v.ok)throw new Error(`Gemini 接口返回 HTTP ${v.status}，请核对 Key 与模型名`);const g=((await v.json())?.candidates?.[0]?.content?.parts||[]).map(I=>I.text||"").join(`
`).trim();if(!g)throw new Error("Gemini 未返回有效文本内容");return{provider:"Gemini",model:_,text:g}}if(e==="openai_compat"){if(!o)throw new Error("调用 OpenAI 兼容接口需要填写临时 API Key");const _=String(l||"https://api.deepseek.com/v1").trim().replace(/\/+$/,""),u=String(p||"deepseek-chat").trim(),v=await b(`${_}/chat/completions`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${o}`},body:JSON.stringify({model:u,temperature:.2,messages:[{role:"system",content:t},{role:"user",content:f}]})});if(!v.ok)throw new Error(`兼容接口返回 HTTP ${v.status}，请核对 Base URL、模型与 Key`);const E=await v.json(),g=String(E?.choices?.[0]?.message?.content||"").trim();if(!g)throw new Error("模型未返回有效文本内容");return{provider:"OpenAI-Compat",model:u,text:g}}if(e==="ollama"){const _=String(l||"http://127.0.0.1:11434").trim().replace(/\/+$/,""),u=String(p||"qwen2.5:7b").trim(),v=await b(`${_}/api/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:u,stream:!1,messages:[{role:"system",content:t},{role:"user",content:f}]})});if(!v.ok)throw new Error(`本机 Ollama 返回 HTTP ${v.status}（请确认已启动 Ollama 并允许跨域）`);const E=await v.json(),g=String(E?.message?.content||"").trim();if(!g)throw new Error("Ollama 未返回有效文本内容");return{provider:"Local Ollama",model:u,text:g}}throw new Error("不支持的模型提供方类型")}{const e=document.createElement("style");e.dataset.studio="sentinelCopilotView",e.textContent=`.v18-ic-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid var(--border);font-size:13px}.v18-ic-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.v18-ic-seat{padding:13px 15px;border-radius:var(--radius-sm);background:var(--panel-alt);border:1px solid var(--border);border-top:2.5px solid var(--accent);min-width:0;transition:border-color .15s ease}.v18-ic-seat:hover{border-color:var(--border-strong)}.v18-seat-macro{border-top-color:var(--st-info)}.v18-seat-risk{border-top-color:var(--st-err)}.v18-seat-charter{border-top-color:var(--st-ok)}.v18-ic-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-bottom:9px;font-size:12.5px}.v18-ic-list{margin:0;padding-left:16px;font-size:12px;line-height:1.68;color:var(--text-sec)}.v18-ic-list li{margin-bottom:7px}.v18-ic-list li:last-child{margin-bottom:0}@media(max-width:1024px){.v18-ic-grid{grid-template-columns:1fr}}
`,document.head.prepend(e)}function H(e){return!Array.isArray(e)||!e.length?'<tr><td colspan="7" class="empty-cell">还没有预警规则。</td></tr>':e.map(n=>{const l=n.status==="triggered"?F("已触发观察","warn"):n.status==="normal"?F("常规区间","ok"):n.status==="disabled"?F("已暂停","neutral"):F("数据暂缺","missing"),p=n._local?'<span class="badge badge-neutral">本机规则</span>':'<span class="badge badge-ok">云端</span>',t=n._local?`<button class="ctrl-btn btn-xs" type="button" data-sent-toggle="${h(n.id)}">${n.enabled?"暂停":"启用"}</button>
           <button class="ctrl-btn btn-xs btn-danger" type="button" data-sent-del="${h(n.id)}">删除</button>`:`<a class="ext-link-btn" href="${h(n.source_url||"#/tab/overview")}" ${String(n.source_url||"").startsWith("http")?'target="_blank" rel="noopener noreferrer"':""}>核验 &#8599;</a>`;return`
        <tr class="${n.triggered?"v10-row-triggered":""}">
          <td>${l}</td>
          <td class="sticky-col">
            <div class="cell-primary">${h(n.name)} ${p}</div>
            <div class="cell-code">${h(n.category||"综合")} · ${h(n.note||n.metric)}</div>
          </td>
          <td class="num"><strong>${h(n.actual_text||"—")}</strong></td>
          <td class="num"><span class="muted">${h(n.threshold_text||"—")}</span></td>
          <td>${h(n.as_of||"—")}</td>
          <td class="num" style="white-space:nowrap">${t}</td>
        </tr>`}).join("")}function G(e){const n=Array.isArray(e?.items)?e.items:[];return n.length?n.map(l=>{const p=l.highlights||{},t=[R(p.cn_temp)?`A股温度 ${Number(p.cn_temp).toFixed(1)}`:null,R(p.us_temp)?`美股温度 ${Number(p.us_temp).toFixed(1)}`:null,R(p.cn_10y)?`中债10Y ${Number(p.cn_10y).toFixed(3)}%`:null,R(p.us_10y)?`美债10Y ${Number(p.us_10y).toFixed(3)}%`:null,R(p.broad_5d_yi)?`宽基5日 ${le(p.broad_5d_yi,1,"亿")}`:null,R(p.us_net_liq_t)?`美元净流动性 $${Number(p.us_net_liq_t).toFixed(2)}T`:null,R(p.triggered_count)?`哨兵触发 ${p.triggered_count} 项`:null].filter(Boolean),f=String(l.path||`./briefs/${l.week_id}.html`);return`
        <article class="v10-brief-card">
          <div class="v10-brief-top">
            <div>
              <span class="badge badge-ok">${h(l.week_id)}</span>
              <strong>${h(l.title||l.week_id)}</strong>
              <div class="cell-code">批次 ${h(l.batch_id||"—")} · 数据截至 ${h(l.as_of||"—")}</div>
            </div>
            <a class="ctrl-btn active" href="${h(f)}" target="_blank" rel="noopener noreferrer">打开静态周报 (支持打印/PDF) &#8599;</a>
          </div>
          <div class="v9-snap-strip">
            ${t.map(c=>`<span class="v9-snap-chip">${h(c)}</span>`).join("")}
          </div>
        </article>`}).join(""):'<div class="chart-empty" style="min-height:84px">暂无归档周报。每周六 08:30 (UTC+8) GitHub Actions 将自动生成并归档一期「全球资金周报」。</div>'}function W(e){const n=e?.facts||[];return n.length?Array.from(new Map(n.map(l=>[l.id,l])).values(),l=>`<div class="answer-fact" tabindex="-1" id="answer-${h(l.id)}">
      <strong>[${h(l.id)}]</strong><span>${h(l.label)} · ${h(l.valueText)}</span>
      <small>${h(l.source)} · ${h(l.asOf)}</small>
    </div>`).join(""):'<span class="muted">等待加载已核验快照...</span>'}function K(e,n="内置可核验引擎"){if(!e)return"";const l=e.verifiedCount>0&&e.unknownIds.length===0?F(`已匹配 ${e.verifiedCount} 个数据编号`,"ok"):e.unknownIds.length>0?F(`未匹配的编号 ${e.unknownIds.join(",")}`,"warn"):F("这段文字没有引用数据编号","neutral"),p=e.adviceFlagCount===0?F("未发现倾向性措辞","ok"):F(`第三方模型输出含 ${e.adviceFlagCount} 处倾向性措辞，请独立核验`,"warn");return`
    <div class="v10-audit-bar">
      <span class="muted">生成方式 · <strong>${h(n)}</strong></span>
      ${l}
      ${p}
    </div>`}function U(e){const n=String(e||"").split(/\r?\n/),l=[];for(const p of n){const t=p.trimEnd();if(!t.trim()){l.push('<div class="v10-md-sp"></div>');continue}let f=h(t).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\[(D\d+)\]/g,'<button type="button" class="v10-cite-pill" data-cite="$1" aria-label="核对数据 $1">[$1]</button>');f.startsWith("### ")?l.push(`<h4 class="v10-md-h4">${f.slice(4)}</h4>`):f.startsWith("&gt; ")?l.push(`<div class="v10-md-quote">${f.slice(5)}</div>`):/^\s*-\s+/.test(t)?l.push(`<div class="v10-md-li">${f.replace(/^\s*-\s+/,"• ")}</div>`):l.push(`<p class="v10-md-p">${f}</p>`)}return l.join("")}function Q(e){if(!e||!Array.isArray(e.seats)||!e.seats.length)return"";const n=e.seats.map(l=>{const p=(l.points||[]).map(t=>`<li>${h(t).replace(/\[(D\d+)\]/g,'<button type="button" class="v10-cite-pill" data-cite="$1" aria-label="核对数据 $1">[$1]</button>')}</li>`).join("");return`<article class="v18-ic-seat v18-seat-${h(l.id)}">
        <div class="v18-ic-head">
          <strong>${h(l.role)}</strong>
          <span class="badge badge-neutral">${h(l.badge)}</span>
        </div>
        <ul class="v18-ic-list">${p}</ul>
      </article>`}).join("");return`<div class="v18-ic-header">
    <strong>从三个角度看这个问题</strong>
    <span class="muted">议题：「${h(e.topic||"")}」 · 批次 ${h(e.batch_id||"—")} · 截至 ${h(e.trade_date||"—")}</span>
  </div>
  <div class="v18-ic-grid">${n}</div>`}function ve({getLatest:e,getCatalog:n,getRtQuotes:l}={}){if(!document.getElementById("sec-v10-sentinel"))return{activate:()=>{},reset:()=>{},redrawTheme:()=>{}};const t={loaded:!1,loading:!1,macro:null,positioning:null,institutions:null,sentinel:null,briefs:null,bookReport:null,localRules:f(),mode:"plain_explainer",includeWealth:!1,lastPacket:null,customByokRendered:!1};function f(){const a=se(M,[]);return Array.isArray(a)?a:[]}function c(){ae(M,t.localRules)}function i(){return t.includeWealth&&oe({latest:e?.(),catalog:n?.(),rtQuotes:l?.()||{}})?.summary||null}function o(){const a=document.getElementById("v10-rule-metric");if(!a||a.options.length>0)return;for(const y of j){const $=document.createElement("option");$.value=y.metric,$.textContent=`${y.label} (${y.unit})`,a.appendChild($)}const s=j[0],r=document.getElementById("v10-rule-op"),m=document.getElementById("v10-rule-val");r&&(r.value=s.defaultOp),m&&(m.value=String(s.defaultVal))}function b(){o();const a=e?.(),s=(t.sentinel?.results||[]).map(S=>({...S,_local:!1})),m=ce(t.localRules,a,t.macro,t.positioning).results.map(S=>({...S,_local:!0})),y=[...s,...m],$=y.filter(S=>S.triggered).length,C=y.filter(S=>S.enabled).length,k=y.filter(S=>S.status==="normal").length,O=document.getElementById("v10-sentinel-kpis");O&&(O.innerHTML=`
        <div class="v9-kpi-box">
          <span class="muted">已触发</span>
          <strong class="${$>0?"val-up":""}">${$} / ${C}</strong>
          <span class="muted">按设定条件核对</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">云端规则</span>
          <strong>${s.length} 条</strong>
          <span class="muted">批次 ${h(t.sentinel?.batch_id||a?.batch_id||"—")}</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">本机规则</span>
          <strong>${m.length} 条</strong>
          <span class="muted">仅保存在当前浏览器</span>
        </div>
        <div class="v9-kpi-box">
          <span class="muted">未触发</span>
          <strong>${k} 条</strong>
          <span class="muted">截至 ${h(t.sentinel?.as_of||a?.meta?.trade_date||"—")}</span>
        </div>`);const N=document.getElementById("v10-sentinel-tbody");N&&(N.innerHTML=H(y),N.querySelectorAll("[data-sent-toggle]").forEach(S=>{S.addEventListener("click",()=>{const P=S.dataset.sentToggle;t.localRules=t.localRules.map(L=>L.id===P?{...L,enabled:L.enabled===!1}:L),c(),b()})}),N.querySelectorAll("[data-sent-del]").forEach(S=>{S.addEventListener("click",()=>{const P=S.dataset.sentDel;t.localRules=t.localRules.filter(L=>L.id!==P),c(),b()})}))}function _(){const a=document.getElementById("v10-briefs-list"),s=document.getElementById("v10-briefs-badge"),r=t.briefs?.items?.length||0;s&&(s.className=`badge ${r>0?"badge-ok":"badge-neutral"}`,s.textContent=r>0?`已归档 ${r} 期`:"待首次归档"),a&&(a.innerHTML=G(t.briefs))}function u(){const a=document.getElementById("v19-bl-body");if(!a)return;const s=D({latest:e?.(),macro:t.macro,positioning:t.positioning,institutions:t.institutions});t.bookReport=s;const r=document.getElementById("v19-bl-badge");r&&s?.summary&&(r.textContent=`量化 ${s.summary.quantWeightPct}% · 框架 ${s.summary.frameworkWeightPct}%`,r.className=`badge ${s.summary.warnCount>=3?"badge-warn":"badge-ok"}`),a.innerHTML=ie(s)}function v(){const a=de({latest:e?.(),macro:t.macro,positioning:t.positioning,sentinel:t.sentinel,wealthSummary:i(),institutions:t.institutions});return t.lastPacket=a,a}function E(a,s,r=null,m=t.lastPacket){const y=document.getElementById("v10-copilot-facts");y&&(y.innerHTML=W(m));const $=pe(a,m),C=document.getElementById("v10-copilot-audit"),k=document.getElementById("v10-copilot-output");if(C&&(C.innerHTML=K($,s)),k){k.dataset.renderedOnce="1",k.innerHTML=r?Q(r):U(a);for(const O of k.querySelectorAll("[data-cite]"))document.getElementById("answer-"+O.dataset.cite)||(O.disabled=!0,O.title="未找到对应的数据")}}function g(){const a=v();if(!a.facts.length)return;const s=document.getElementById("v10-copilot-input")?.value||"";if(t.customByokRendered=!1,t.mode==="ic_debate"){const r=V(a,s);E(r.markdown,"三方观点",r)}else E(ue(t.mode,a,s),"本机解读")}function I(){b(),_(),u();const a=v();document.getElementById("v10-copilot-output")&&!t.customByokRendered&&a.facts.length&&g()}document.getElementById("v10-copilot-output")?.addEventListener("click",a=>{const s=a.target.closest("[data-cite]");if(!s)return;const r=document.getElementById("answer-sources"),m=document.getElementById("answer-"+s.dataset.cite);!m||!r||(r.open=!0,m.focus({preventScroll:!0}),m.scrollIntoView({block:"center",behavior:"instant"}))}),document.getElementById("v10-rule-metric")?.addEventListener("change",a=>{const s=j.find(y=>y.metric===a.target.value);if(!s)return;const r=document.getElementById("v10-rule-op"),m=document.getElementById("v10-rule-val");r&&(r.value=s.defaultOp),m&&(m.value=String(s.defaultVal))}),document.getElementById("v10-rule-form")?.addEventListener("submit",a=>{a.preventDefault();const s=document.getElementById("v10-rule-metric")?.value||"",r=j.find(C=>C.metric===s)||{label:s,unit:"",category:"自定义"},m=document.getElementById("v10-rule-op")?.value||"<=",y=Number(document.getElementById("v10-rule-val")?.value);if(!Number.isFinite(y))return;const $=document.getElementById("v10-rule-name")?.value?.trim();t.localRules.push({id:`local_${Date.now()}_${Math.random().toString(36).slice(2,6)}`,name:$||`${r.label} ${m} ${y}${r.unit}`,category:r.category,metric:s,operator:m,threshold:y,unit:r.unit,enabled:!0,note:"本机自定义观察阈值（可导出同步至 config/sentinel_rules.json）",source_url:"#/tab/sentinel"}),c(),a.target.reset(),o(),b()}),document.getElementById("btn-v10-copy-brief")?.addEventListener("click",async()=>{const a=t.sentinel?.brief_text||"暂无已生成的哨兵简报文本。",s=document.getElementById("v10-sent-notice");try{await navigator.clipboard.writeText(a),s&&(s.textContent="已复制预警简报。",s.classList.remove("hidden"))}catch{s&&(s.textContent=a,s.classList.remove("hidden"))}}),document.getElementById("btn-v10-copy-rules-json")?.addEventListener("click",async()=>{const s=[...(t.sentinel?.results||[]).map(({id:y,name:$,category:C,metric:k,operator:O,threshold:N,unit:S,enabled:P,note:L,source_url:z})=>({id:y,name:$,category:C,metric:k,operator:O,threshold:N,unit:S,enabled:P,note:L,source_url:z})),...t.localRules],r=JSON.stringify({schema_version:1,rules:s},null,2),m=document.getElementById("v10-sent-notice");try{await navigator.clipboard.writeText(r),m&&(m.textContent=`已复制合并后的 ${s.length} 条规则 JSON，可直接粘贴至仓库 config/sentinel_rules.json 开启云端 Webhook 推送。`,m.classList.remove("hidden"))}catch{m&&(m.textContent="请检查浏览器剪贴板权限。",m.classList.remove("hidden"))}}),document.getElementById("sec-v19-book-lenses")?.addEventListener("click",a=>{const s=a.target.closest("[data-bl-debate]");if(!s||!t.bookReport)return;const r=(t.bookReport.lenses||[]).find(y=>y.id===s.dataset.blDebate);if(!r)return;const m=document.getElementById("v10-copilot-input");m&&(m.value=r.debatePrompt),t.mode="ic_debate",document.querySelectorAll("[data-v10-mode]").forEach(y=>y.classList.toggle("active",y.dataset.v10Mode==="ic_debate")),g(),J("sec-v10-copilot")}),document.querySelectorAll("[data-v10-mode]").forEach(a=>{a.addEventListener("click",()=>{t.mode=a.dataset.v10Mode,document.querySelectorAll("[data-v10-mode]").forEach(s=>s.classList.toggle("active",s.dataset.v10Mode===t.mode)),g()})}),document.getElementById("v10-copilot-include-wealth")?.addEventListener("change",a=>{t.includeWealth=!!a.target.checked,t.customByokRendered?v():g()}),document.getElementById("btn-v10-run-builtin")?.addEventListener("click",()=>{g()}),document.getElementById("btn-v10-copy-prompt")?.addEventListener("click",async()=>{const a=v(),s=document.getElementById("v10-copilot-input")?.value||"",{fullCopyPrompt:r}=Y(t.mode,a,s),m=document.getElementById("v10-copilot-msg");try{await navigator.clipboard.writeText(r),m&&(m.textContent=`已复制问题和 ${a.facts.length} 项数据。`,m.classList.remove("hidden"))}catch{m&&(m.textContent="剪贴板写入失败，请手动允许权限。",m.classList.remove("hidden"))}}),document.getElementById("v10-byok-provider")?.addEventListener("change",a=>{const s=a.target.value,r=document.getElementById("v10-byok-base"),m=document.getElementById("v10-byok-model");s==="gemini"?(r&&(r.value="https://generativelanguage.googleapis.com"),m&&(m.value="gemini-2.5-flash")):s==="openai_compat"?(r&&(r.value="https://api.deepseek.com/v1"),m&&(m.value="deepseek-chat")):s==="ollama"&&(r&&(r.value="http://127.0.0.1:11434"),m&&(m.value="qwen2.5:7b"))}),document.getElementById("btn-v10-run-byok")?.addEventListener("click",async()=>{const a=document.getElementById("v10-copilot-msg"),s=document.getElementById("btn-v10-run-byok");try{s&&(s.disabled=!0),a&&(a.textContent="正在等待模型回答…",a.classList.remove("hidden"));const r=v(),m=document.getElementById("v10-copilot-input")?.value||"",{systemPrompt:y,userPrompt:$}=Y(t.mode,r,m),C=await fe({provider:document.getElementById("v10-byok-provider")?.value||"gemini",apiKey:document.getElementById("v10-byok-key")?.value||"",baseUrl:document.getElementById("v10-byok-base")?.value||"",model:document.getElementById("v10-byok-model")?.value||"",systemPrompt:y,userPrompt:$});t.customByokRendered=!0,E(C.text,`${C.provider} (${C.model})`,null,r),a&&(a.textContent="回答已生成。可在下方核对数据来源。",a.classList.remove("hidden"))}catch(r){a&&(a.textContent=r?.message||"自定义模型调用失败",a.classList.remove("hidden"))}finally{s&&(s.disabled=!1)}});let d=0;async function w(a=!1){if(t.loading)return;if(t.loaded&&!a){I();return}t.loading=!0;const s=++d;try{const[r,m,y,$,C]=await Promise.all([X().catch(()=>null),Z().catch(()=>null),ee().catch(()=>null),te().catch(()=>null),ne().catch(()=>null)]);if(s!==d)return;t.macro=r,t.positioning=m,t.sentinel=y,t.briefs=$,t.institutions=C,t.loaded=!0,I()}finally{s===d&&(t.loading=!1)}}function A(){d+=1,t.loading=!1,t.loaded=!1,t.macro=null,t.positioning=null,t.institutions=null,t.sentinel=null,t.briefs=null,t.bookReport=null}return{activate:w,reset:A,redrawTheme:()=>t.loaded&&I()}}{const e=document.querySelector("#panel-sentinel[data-deferred]");e&&(e.innerHTML=`<div class="panel-card anchor-sec" id="sec-v10-sentinel">
<div class="card-head wrap-head">
<div>
<h3>预警规则</h3>
<p class="card-sub">查看哪些条件已经触发。自定义规则只保存在这台设备上。</p>
</div>
<div class="toolbar">
<button class="ctrl-btn btn-xs" id="btn-v10-copy-brief" type="button">复制预警简报</button>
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
<option value="<=">≤ 不高于</option>
<option value=">=">≥ 不低于</option>
<option value="<">&lt; 低于</option>
<option value=">">&gt; 高于</option>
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
<summary>设置云端提醒（Webhook 或 Telegram）</summary>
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
<p class="card-sub">每周六汇总行情、资金流、利率和预警。打开后可打印或保存为 PDF。</p>
</div>
</div>
<div class="v10-briefs-list" id="v10-briefs-list"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v19-book-lenses">
<div class="card-head wrap-head">
<div>
<h3>经典投资框架 <span class="badge badge-neutral" id="v19-bl-badge">按需校准</span></h3>
<p class="card-sub">从四种投资思路出发，看它们关注的指标今天处在什么位置。</p>
</div>
</div>
<div id="v19-bl-body"></div>
</div>
<div class="panel-card anchor-sec" id="sec-v10-copilot">
<div class="card-head wrap-head">
<div>
<h3>研究问答</h3>
<p class="card-sub">选一个问题开始。点答案里的编号，可以核对日期和来源。</p>
</div>
</div>
<div class="toolbar" style="margin:10px 0">
<button class="ctrl-btn active" data-v10-mode="plain_explainer" type="button">解读市场</button>
<button class="ctrl-btn" data-v10-mode="devils_advocate" type="button">看看风险</button>
<button class="ctrl-btn" data-v10-mode="filing_checklist" type="button">核对公告</button>
<button class="ctrl-btn" data-v10-mode="ic_debate" type="button">对比三种观点</button>
</div>
<div class="v10-copilot-inputs">
<textarea class="v9-textarea" id="v10-copilot-input" rows="2" placeholder="输入代码、配置比例或问题。留空则解读本期数据。"></textarea>
<div class="toolbar" style="justify-content:space-between;margin-top:8px">
<label class="v10-check-label">
<input type="checkbox" id="v10-copilot-include-wealth" />
<span>使用本机账本的资产比例，不含金额明细</span>
</label>
<div class="toolbar">
<button class="ctrl-btn active" id="btn-v10-run-builtin" type="button">生成解读</button>
<button class="ctrl-btn" id="btn-v10-copy-prompt" type="button">复制提问与数据</button>
</div>
</div>
</div>
<details class="v9-gist-details" style="margin-bottom:10px">
<summary>连接自己的模型（可选）</summary>
<div class="v9-gist-body">
<p class="muted" style="margin:0 0 8px;font-size:12px">密钥仅在本页使用。发送时，所选服务会收到问题和所附数据。请先确认内容。</p>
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
<div class="v10-output-box" id="v10-copilot-output"></div>
<div id="v10-copilot-audit"></div>
<details class="fold-notes" id="answer-sources">
<summary>本次解读的数据与来源</summary>
<div id="v10-copilot-facts"></div>
</details>
</div>`,e.removeAttribute("data-deferred"))}export{G as buildBriefArchiveHtml,K as buildCopilotAuditHtml,W as buildCopilotFactsChipsHtml,Q as buildIcDebateHtml,H as buildSentinelRulesHtml,ve as initSentinelCopilotView,U as renderSafeBriefMarkdown};
