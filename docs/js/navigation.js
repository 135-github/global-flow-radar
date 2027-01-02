// Each chapter starts at a top-level block. The directory, search and URLs
// share the same stable anchor IDs, including when the HTML is loaded later.
import { escHtml as h } from "./format.js";

export const spaces = {
  funds: ["我的资产", [
    ["我的资产","fund-book","持仓明细与资产分布"],
    ["下一笔","fund-plan","按方向补差与定投计划"],
    ["持仓研究","fund-list","企业质量、分红、估值和场外基金"],
    ["复盘","fund-review","现金流、真实收益和观察记录"],
    ["全球影响","fund-impact","持仓与全球市场"]
  ]],
  overview: ["市场总览", [
    ["行情", "quotes-focus", "市场走势", "v5-watch", "我的自选"],
    ["市场简报", "v5-brief", "涨跌家数与每日变化", "overview-kpis", "关键指标", "v12-overview-strip", "筛选结果", "v5-flow-preview", "板块资金"],
    ["好公司研究库", "daily-stock", "好公司研究库 · 长期复利与配置"],
    ["热力图", "heat-area", "全球资产热力图"],
    ["市场温度", "sec-temp-gauge", "市场温度与历史分位", "overview-facts", "南向资金与利差"],
    ["跨市对比", "sec-ov-norm", "多市场走势对比", "sec-ov-bottom", "申赎排行与回撤"]
  ]],
  global: ["全球行情", [["行情列表","global-board","全球资产报价与涨跌幅"]]],
  etf: ["ETF 资金流", [
    ["板块轮动","etf-coverage","ETF 份额、净值与申赎","v5-rotation","资金流向与板块轮动"],
    ["宽基走势","sec-etf-chart","宽基净申赎与累计资金"],
    ["逐只对比","sec-etf-table","单只 ETF 多周期资金流"]
  ]],
  radar: ["条件筛选", [["条件筛选","sec-v12-presets","筛选条件与预设","sec-v12-matrix","筛选结果","sec-v12-spotlight","触发价格与历史表现"]]],
  macro: ["宏观与政策", [
    ["资金环境","macro-intro","宏观指标","sec-macro-us-liq","美元流动性","sec-macro-rates","实际利率与通胀","sec-macro-cn","中国信贷与外汇储备"],
    ["资产决策","decision-center","全球资产决策研究平台"],
    ["财富迁移研究","wealth-center","全球宏观与财富迁移研究中心"],
    ["假设追踪","hypothesis-center","宏观假设长期追踪"],
    ["政策动向","sec-v19-policy-compass","政策纪要与行业动向"],
    ["经济周期","sec-v7-resonance","跨市场资金对比","sec-v7-regime","经济周期四象限"],
    ["机构持仓","sec-v7-cot","期货持仓 CFTC","sec-v13-13f","美股机构持仓 13F"],
    ["基金折溢价","sec-v13-qdii","跨境 QDII 与黄金 ETF 折溢价"],
    ["指标来源","sec-macro-sources","宏观数据来源与频率"]
  ]],
  bonds: ["利率与股债", [
    ["国债利率","bond-spread-strip","中美利差","sec-bond-curves","收益率曲线与历史利差","sec-bond-regime","利率区间"],
    ["股债强弱","sec-eq-bond","股债相对强弱与历史分位"]
  ]],
  research: ["回测与风险", [
    ["策略回测","sec-v15-strategy-lab","策略回测与样本外检验"],
    ["定投回测","sec-backtest","定投与再平衡回测"],
    ["资产对比","sec-compare","多资产走势叠加","sec-v8-quad","四图联动","sec-corr","资产相关性"],
    ["风险测算","sec-v8-risk","风险平价与权重","sec-v8-bond-sim","债券久期与票息","sec-v8-mc","危机回放与蒙特卡洛模拟"],
    ["财经日历","sec-macro","经济数据与央行日历"]
  ]],
  calc: ["交易账本", [
    ["持仓盈亏","sec-portfolio","持仓与盈亏"],
    ["交易账本","sec-v9-fifo","分批交易与赎回费","sec-v17-statement-import","导入账单"],
    ["资产配置","sec-calc-main","配置比例计算器","sec-v14-payday","新增资金再平衡","sec-v19-rebalance","目标权重调整"],
    ["风险检查","sec-v9-ips","持仓分布与投资纪律","sec-v16-war-room","宏观冲击模拟","sec-stress-sandbox","组合压力测试"],
    ["退休规划","sec-v17-life-planner","退休现金流与提取率"],
    ["日记与备份","sec-v9-journal","复盘日记","sec-v9-vault","加密备份与恢复","sec-calc-memo","投资术语"]
  ]],
  sentinel: ["预警与研报", [
    ["预警规则","sec-v10-sentinel","预警规则与通知"],
    ["资金周报","sec-v10-briefs","历史周报"],
    ["投资框架","sec-v19-book-lenses","经典投资框架"],
    ["研究问答","sec-v10-copilot","数据问答与多角度分析"]
  ]],
  method: ["数据与设置", [
    ["可信度中心","trust-center","数据可信度中心","quality-center","ETF 数据完整性","sec-v105-sla","近 30 日可用性"],
    ["采集来源","source-board","数据渠道与更新日期"],
    ["计算方法","method-guide","口径与延迟说明"],
    ["官方链接","sec-authority-sources","交易所与官方机构"],
    ["行情设置","sec-worker-config","盘中行情中转地址"]
  ]],
  detail: ["标的详情", [["详情","sec-detail-hero","核心报价与指标","sec-detail-kline","K 线与指标","detail-period-returns","阶段涨跌收益","detail-etf-flow-card","ETF 净申赎"]]],
  explorer: ["行情探索", [["探索","sec-explorer-hero","即时行情概览","sec-explorer-chart","EMA20 走势","sec-explorer-config","纳入永久跟踪"]]]
};

const sections = new Map();
const hints = {
  "fund-review":"复盘 年化 现金流 收益 期初 记一笔",
  "fund-book":"我的基金 基金持仓 清单 金额 重叠 导入",
  "fund-list":"挑基金 企业 低估 分红 价值发现 周期 产业 选股 场外 联接 QDII A类 C类 费率 申购",
  "fund-plan":"配组合 基金配置 每月定投 预算 复利",
  "fund-impact":"看影响 利率 汇率 债券 黄金 全球 方向",
  "etf-coverage":"ETF净值 份额 披露 申赎 资金流向 缺口 板块轮动",
  "sec-etf-table":"ETF明细 单只基金 申赎 净值对比 基金对比",
  "quotes-focus":"今日市场 今日行情", "heat-area":"涨跌热力图", "sec-ov-norm":"跨市场对比",
  "decision-center":"全球资产决策研究平台 历史相似时期对照 组合压力测试 投资逻辑失效预警 风险敞口",
  "hypothesis-center":"宏观假设长期追踪 复盘日历 备份 恢复 判断 验证 失效 复盘 跟踪 研究记录 预测",
  "wealth-center":"美债 美国财政 债务模拟器 AI投资回报 购买力 通胀 跨境资金 全球财富迁移地图 战略资源 铜 电力 情景推演 历史验证",
  "trust-center":"按日核对 异常 重试 数据源 历史缺口 补采 份额 历史净值 缓存 报价冲突",
  "daily-stock":"每日一股 A股 股票推荐 好公司 财报 盈利 现金流 负债 风险 估值 行业竞争力 股息率 分红 公司档案 入选跟踪 长期复利 严选 配比 资产配置 被动基金 尽调",
  "sec-v17-statement-import":"账单导入 交割单 CSV",
  "sec-v10-copilot":"投研 副驾驶 投委会",
  "sec-v12-presets":"条件雷达 筛选器",
  "sec-v10-sentinel":"哨兵 提醒", "sec-v17-life-planner":"FIRE SWR 提领率",
  "sec-v19-rebalance":"Black-Litterman", "sec-v14-payday":"发薪日",
  "sec-v105-sla":"sla", "sec-v9-fifo":"fifo 交易记录", "sec-v19-book-lenses":"名著 透镜",
  "sec-worker-config":"Cloudflare Worker", "sec-v19-policy-compass":"罗盘",
  "sec-macro":"经济日历 CPI 非农 LPR FOMC", "sec-corr":"相关性矩阵", "sec-portfolio":"持仓管理"
};
for (const [tab,[title,groups]] of Object.entries(spaces)) {
  for (const [group,...pairs] of groups) {
    for (let i=0; i<pairs.length; i+=2) {
      const id = pairs[i], label = pairs[i+1];
      sections.set(id, {id,tab,title,group,first:pairs[0],label});
    }
  }
}
export const studies = {
  cards:["公司档案","个股档案","财报","公司估值","尽调"],
  plan:["资产配比","配置方案","被动基金"],
  daily:["每日一股","每日一只","往期研究"],
  track:["入选跟踪","历史入选","入选表现"]
};
export function findTools(needle, limit=5) {
  const query=needle?.normalize("NFKC").trim().toLowerCase();
  if (!query) return [];
  const words=query.split(/\s+/);
  const found = [];
  for (const item of sections.values()) {
    const {id,label,title,group,tab,first} = item;
    if (tab === "detail" || tab === "explorer") continue;
    const company=id==="daily-stock";
    const study=company && Object.keys(studies).find(key=>studies[key].some(alias=>query.includes(alias)));
    const heading=company ? group : title;
    const names=[label,...(id===first || words.length>1 ? [group,heading] : [])].map(x=>x.toLowerCase());
    const terms=[...names,hints[id]||"",...(study ? studies[study] : [])].join(" ").toLowerCase();
    if (!words.every(word=>terms.includes(word))) continue;
    const rank=study || names[0]===query || (id===first && names.includes(query)) ? 0 :
      names[0].includes(query) ? 1 : id===first && names[1].includes(query) ? 2 : id===first ? 3 : 4;
    const region=heading===group || (id===first && !study) ? heading : heading+" / "+group;
    found.push({id,name:study ? studies[study][0] : label,region,rank,_tool:true,...(study ? {study} : {})});
  }
  return found.sort((a,b)=>a.rank-b.rank).slice(0,limit);
}

export function recentSections(id) {
  const key="gfr_recent_sections";
  let list=[];
  try {
    const saved=JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(saved)) list=saved.filter(k=>sections.has(k)).slice(0,5);
    if (id && id!==list[0] && sections.has(id)) {
      list=[id,...list.filter(k=>k!==id)].slice(0,5);
      sessionStorage.setItem(key,JSON.stringify(list));
    }
  } catch {}
  return list;
}

export function recentTools() {
  return recentSections().slice(1,4).map(id=>sections.get(id));
}

export function currentSection(tab,params) {
  const key = params.get("section") || (tab==="overview" && params.has("temp") ? "sec-temp-gauge"
    : tab==="bonds" && params.has("pair") ? "sec-eq-bond"
    : tab==="etf" && params.has("view") ? "sec-etf-table" : "");
  const item = sections.get(key);
  return item?.tab===tab ? item : sections.get(spaces[tab][1][0][1]);
}
export function openSection(id,study) {
  const dest = sections.get(id);
  if (!dest) return;
  if (dest.tab==="detail" || dest.tab==="explorer") return scrollToItem(id);
  const mode=id==="daily-stock" && Object.hasOwn(studies,study) ? "&study="+study : "";
  const next = "#/tab/"+dest.tab+"?section="+id+mode;
  if (location.hash===next) scrollToItem(id);
  else location.hash=next;
}
function scrollToItem(id) {
  const node=document.getElementById(id);
  if (!node) return;
  if (node.tagName==="DETAILS") node.open=true;
  node.scrollIntoView({block:"start",behavior:"instant"});
}

export function displaySection(tab,section,scroll=false) {
  const panel = document.getElementById("panel-"+tab);
  if (!panel?.classList.contains("active") || panel.hasAttribute("data-deferred")) return;
  let group = spaces[tab][1][0][1];
  for (const block of panel.children) {
    if (block.hasAttribute("data-retry-view")) continue;
    const item=sections.get(block.id);
    if (item) group=item.first;
    block.classList.toggle("off-topic",group!==section.first);
  }
  panel.dataset.section=section.first;
  if (scroll && section.id!==section.first) scrollToItem(section.id);
  if (scroll && section.id===section.first) window.scrollTo({top:0,behavior:"instant"});
}

export function renderDirectory(tab,section,onAction) {
  if (tab!=="detail" && tab!=="explorer") recentSections(section.first);
  const bar=document.getElementById("section-shortcuts");
  const menu=document.getElementById("subnav-inner");
  const company=section.first==="daily-stock";
  const context=company?"company":tab;
  const groups=tab==="overview" ? spaces.overview[1].filter(([,id])=>(id==="daily-stock")===company) : spaces[tab][1];
  const buttons=groups.map(([name,id])=>`<button type="button" data-section="${id}" aria-pressed="${section.first===id}">${h(name)}</button>`).join("");
  bar.hidden=tab==="funds" || groups.length<2;
  const firstMount = !bar.dataset.tab;
  if (bar.dataset.tab!==context) {
    bar.dataset.tab=context;
    bar.innerHTML=groups.length>1 ? buttons : "";
  } else {
    for (const btn of bar.children) btn.setAttribute("aria-pressed",String(btn.dataset.section===section.first));
  }
  const active=bar.querySelector('[aria-pressed=true]');
  // A new first tab is already left-aligned. Avoid measuring the whole page
  // while the watchlist and trend chart are still being mounted.
  if (active && active!==bar.firstElementChild) {
    bar.dataset.scrolled="1";
    bar.scrollLeft=active.offsetLeft - (bar.clientWidth-active.offsetWidth)/2;
  } else if (active && !firstMount && bar.dataset.scrolled) {
    bar.scrollLeft = 0;
    delete bar.dataset.scrolled;
  }
  if (menu.dataset.tab === context) return;
  menu.dataset.tab = context;
  const back=tab==="detail"||tab==="explorer";
  menu.innerHTML=(back?'<button class="subnav-pill" data-back type="button">← 返回</button>':"")+
    groups.map(([name,...pairs])=>`<div class="index-group">${groups.length>1?`<strong>${h(name)}</strong>`:""}${pairs.map((id,i)=>i%2?"":`<button class="subnav-pill" type="button" data-section="${id}">${h(pairs[i+1])}</button>`).join("")}</div>`).join("");
  bar.onclick=menu.onclick=event=>{
    const btn=event.target.closest("button");
    if (!btn) return;
    if (menu.contains(btn)) document.getElementById("btn-toggle-subnav").click();
    if (btn.hasAttribute("data-back")) onAction("detail-back");
    else openSection(btn.dataset.section);
  };
}

export async function shareRoute(button, hash) {
  if (!button || button.disabled) return;
  // Capturing the button before awaiting is essential: currentTarget is cleared after dispatch.
  const label = button.textContent;
  const base = location.protocol === "file:" ? "https://135-github.github.io/global-flow-radar/" : location.href;
  const url = new URL(hash, base).href;
  button.disabled = true;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = "已复制";
  } catch {
    button.textContent = "手动复制";
    window.prompt("浏览器未允许自动复制，请复制下方链接", url);
  } finally {
    setTimeout(() => { button.textContent = label; button.disabled = false; }, 1400);
  }
}
