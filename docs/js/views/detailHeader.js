import { escHtml, fmtArrowChange, fmtNum, fmtSigned, isValidNum, valClass } from "../format.js";
import { needsValuationCheck, quoteStamp } from "../components.js";
import { auditView, usedClose } from "../quality.js";
import { getOfficialLinks } from "../links.js";

export function detailSession(item, quote) {
  // A partial quote from a later session must not inherit yesterday's open/high/low.
  const sameDay = !quote || (item.as_of && quote.quoteTime?.slice(0,10) === item.as_of);
  const pick = (key, fallback) => quote?.[key] ?? (sameDay ? item[fallback] : null);
  const prev = pick("prevClose","prev_close");
  const high = pick("high","high"), low = pick("low","low");
  const range = isValidNum(high) && isValidNum(low) && prev>0 && high>=low
    ? (high-low)*100/prev : sameDay ? item.amplitude_pct : null;
  return { prev, high, low, range, open: pick("open","open") };
}

function cells(items) {
  return items.map(([l,v])=>`<div class="dm-cell"><div class="dm-lbl">${escHtml(l)}</div><div class="dm-val">${escHtml(v)}</div></div>`).join("");
}

let lastDetail;
export function renderDetailHeader(item, rtQuote, isStarred) {
  const el = id => document.getElementById(id);
  const px = rtQuote?.price ?? item.price;
  const chg = rtQuote ? rtQuote.changePct : item.change_pct;
  const dec = isValidNum(px) && Number(px) < 20 ? 3 : 2;
  const watch = el("btn-detail-watch");
  if (watch && watch.getAttribute("aria-pressed")!==String(isStarred)) {
    watch.textContent = isStarred ? "已加入自选" : "加入自选";
    watch.classList.toggle("active",isStarred);
    watch.setAttribute("aria-pressed",String(isStarred));
  }
  const grid = el("detail-metrics-grid");
  const same = lastDetail?.item === item && grid.childElementCount;
  if (same && lastDetail.quote === rtQuote) return;
  lastDetail = {item,quote:rtQuote};
  el("detail-price").textContent = fmtNum(px,dec);
  const change = el("detail-change");
  change.className = "detail-change "+valClass(chg);
  change.textContent = fmtArrowChange(chg,2,"%");
  const stamp = el("detail-freshness");
  stamp.textContent = quoteStamp(item,rtQuote);
  stamp.classList.toggle("is-cached",!rtQuote && !!item.data_source?.includes("缓存"));
  stamp.title = (rtQuote ? rtQuote.source : item.data_source) || "";
  const x = detailSession(item,rtQuote);
  const session = cells([
    ["昨收",fmtNum(x.prev,dec)],["今开",fmtNum(x.open,dec)],
    ["最高 / 最低",fmtNum(x.high,dec)+" / "+fmtNum(x.low,dec)],["振幅",fmtNum(x.range,2,"%")]
  ]);
  if (el("detail-session").dataset.key!==session) {
    el("detail-session").innerHTML = session;
    el("detail-session").dataset.key = session;
  }
  if (same) return;

  el("detail-name").textContent = item.name;
  el("detail-sub").textContent = [item.id,item.exchange || item.region || item.market,
    item.index_tracked || item.tracked_index].filter(Boolean).join(" · ");
  grid.innerHTML = cells([
    ["52周区间",fmtNum(item.low_52w,dec)+" – "+fmtNum(item.high_52w,dec)],
    ["距52周高点",fmtSigned(item.drawdown_52w_pct,2,"%")],
    ["52周分位",fmtNum(item.percentile_52w,1,"%")],
    [item.volume_unit==="HKD"?"20日成交额比":"20日量比",fmtNum(item.volume_ratio,2,"x")]
  ]);
  const evidence = el("detail-evidence");
  const fund = !!(item.shares_as_of || item.flow_as_of || item.flow_audit);
  evidence.open = false;
  evidence.querySelector("summary").textContent = fund ? "查看份额、净值、计算明细与来源" : "查看行情来源与核验链接";
  const summary = el("detail-flow-summary");
  summary.hidden = !fund;
  summary.replaceChildren();
  if (fund) {
    const day = item.flow_audit?.valuation_date;
    const pending = needsValuationCheck(item);
    const note = pending && usedClose(item) ? "按收盘价估算 · 当日净值待补" :
      pending ? (day ? "按 "+day+" 净值估算" : "净值日期待核对") :
      isValidNum(item.net_flow_yi) ? "按当日净值估算" : "申赎待核对";
    summary.innerHTML = `<div class="flow-heading"><strong>${escHtml(item.flow_as_of||"")} 净申赎</strong>
      <span class="${pending||!isValidNum(item.net_flow_yi)?"is-cached":""}">${escHtml(note)}</span></div>
      <div class="detail-metrics-grid">${cells([
        ["单日（亿元）",fmtSigned(item.net_flow_yi,2)],["5日（亿元）",fmtSigned(item.flow_5d_yi,2)],
        ["20日（亿元）",fmtSigned(item.flow_20d_yi,2)],["总份额（亿份）",fmtNum(item.shares_yi,2)]
      ])}</div>`;
  }
  const metrics = [];
  metrics.push(["收盘行情来源", item.data_source || "未记录"], ["行情日期", item.as_of || "—"]);
  if (item.expected_close && item.expected_close !== item.as_of) {
    metrics.push(["待更新至", item.expected_close]);
  }
  if (item.volume_review) metrics.push(["量能核验", item.volume_review.reason + " · 原值 " + item.volume_review.raw]);
  if (fund) {
    metrics.push(["份额日期",item.shares_as_of || "—"],["净值日期",item.nav_as_of || "—"]);
    metrics.push(["申赎统计日", item.flow_as_of || "—"], ["连续有效记录", `${item.valid_sessions ?? "—"} 个交易日`]);
    metrics.push(["申赎估值口径", item.net_flow_method || "缺连续份额或估值"]);
    metrics.push(["单位净值",fmtNum(item.nav,4)],["同日折溢价",item.nav_as_of && item.nav_as_of===item.as_of ? fmtSigned(item.premium_pct,2,"%") : "—"]);
    metrics.push(["份额日变动", isValidNum(item.share_diff_yi) ? `${fmtSigned(item.share_diff_yi, 3)} 亿份` : "—"]);
    const streak = item.flow_streak;
    metrics.push(["连续净申赎", streak > 0 ? `连入${streak}日` : streak < 0 ? `连出${Math.abs(streak)}日` : "—"]);
    metrics.push(["申赎日三因子评分", isValidNum(item.three_factor_score) ? `${item.three_factor_score} (${item.signal})` : item.signal || "—"]);
  }

  el("detail-data-fields").innerHTML = cells(metrics);
  el("detail-audit").innerHTML = item.flow_audit ? auditView(item,false) : "";
  const links = getOfficialLinks(item);
  const authLinks = links.filter((l) => l.tier === "authority");
  const refLinks = links.filter((l) => l.tier !== "authority");
  const mkLink = (lk) => `<a class="ext-link-btn ${lk.tier === "authority" ? "ext-link-auth" : ""}" href="${escHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escHtml(lk.label)} &#8599;</a>`;
  document.getElementById("detail-official-links").innerHTML =
    (authLinks.length ? `<span class="muted">独立核验入口：</span>` + authLinks.map(mkLink).join("") : "") +
    (refLinks.length ? `<span class="muted" style="margin-left:${authLinks.length ? "6px" : "0"}">行情参考：</span>` + refLinks.map(mkLink).join("") : "");
}
