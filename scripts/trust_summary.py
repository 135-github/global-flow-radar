"""Write a compact, credential-free GitHub Actions summary, even after a failed step."""
import json
import os
from pathlib import Path


def summary(doc, failed):
    if failed:
        return "采集或发布失败，请查看本次运行日志并核对上一份有效快照。", ["::error::Radar collection or publication failed"]
    c, a = doc["coverage"], doc["actions"]
    changes = doc["changes"]
    lines = [f"交易日 {doc['target']} · 批次 `{doc['batch_id']}`",
             f"ETF 共 {c['total']} 只，份额 {c['shares']}，资金流 {c['flow']}，当日净值 {c['nav']}。",
             f"本轮补回 {a.get('nav', 0) + a.get('shares', 0)} 条，历史缺口 {doc['gaps']['total']} 条。",
             f"需复核 {len(doc['alerts'])} 项，待披露 {doc['counts']['pending']} 项。"]
    notices, source_warnings = [], []
    if doc.get("health"):
        lines += ["### 数据源健康（本批可用率）",
                  "待披露项目不计入分母，重试按标的合并。"]
        for row in doc["health"]:
            c = row["counts"]
            n = sum(c.values()) - c["pending"]
            result = f"{row['score']}% · {c['ok']}/{n}" if n else "等待披露"
            lines.append(f"- {row['name']} · {result}")
            if n >= 3 and row["score"] < 60:
                source_warnings.append(f"::warning::数据源可用率偏低 · {row['name']} · {result}")
        lines.append(f"本批有 {len(doc['alerts'])} 项最终记录需要复核，备用源已接替的请求单独计分。")
    recent = doc.get("recent", {})
    if recent:
        lines.append("### 最近交易日净值核对")
        for day in sorted(recent, reverse=True)[:3]:
            entries = recent[day]
            gaps = sorted(k for k, v in entries.items() if v.get("nav") is None)
            mark = " · 待补 " + "、".join(gaps) if gaps else ""
            link = "https://135-github.github.io/global-flow-radar/#/tab/method?section=trust-center&date=" + day
            lines.append(f"- [{day}]({link}) · 净值 {len(entries)-len(gaps)}/{len(entries)}{mark}")
    for entry in changes:
        key = entry["key"].replace("\n", "").replace("\r", "").replace("%", "%25")
        clear = entry["change"] == "resolved"
        label = "已恢复" if clear else ("沿用缓存" if entry["state"] == "cached" else "需复核")
        if key.startswith("market/") and entry.get("expected"):
            label += f" · 应有收盘 {entry['expected']} · 已有记录 {entry.get('as_of') or '无'}"
            label = label.replace("\r", "").replace("\n", "").replace("%", "%25")
        lines.append(f"- {label} · `{key}`")
        notices.append(f"::{'notice' if clear else 'warning'}::{key} {label}")
    # Published record changes take priority over individual feed diagnostics.
    return "\n\n".join(lines), notices + source_warnings


def review_summary(doc, batch):
    if doc.get("batch_id") != batch:
        raise ValueError("Research and trust batch mismatch")
    review = doc["review"]
    topics = {r["key"]: r["topic"] for r in doc["tracking"]["items"]}
    labels = {"hit":"命中", "miss":"未命中", "inactive":"未触发", "missed":"缺少事先信号",
              "revision":"数据修订，保留原判", "passed":"轮次通过", "failed":"轮次失效", "locked":"信号已保存"}
    waiting = [topics[r["key"]] for r in review["entries"] if r["state"] in ("source","waiting","signal")]
    lines = ["## [宏观复盘日历](https://135-github.github.io/global-flow-radar/#/tab/macro?section=hypothesis-center)",
             f"本批 {len(review['events'])} 项变化 · 仍待数据 {len(waiting)} 项"]
    if waiting:
        lines.append("等待更新 · " + "、".join(waiting))
    for event in review["events"]:
        lines.append(f"- {topics[event['key']]} · {event['period']} · {labels[event['kind']]}")
    return "\n".join(lines)


if __name__ == "__main__":
    failed = os.environ["JOB_STATUS"] != "success"
    data = {} if failed else json.loads(Path("docs/data/trust.json").read_text(encoding="utf8"))
    message, notices = summary(data, failed)
    if not failed:
        research = json.loads(Path("docs/data/wealth.json").read_text(encoding="utf8"))
        message += "\n\n" + review_summary(research, data["batch_id"])
        decision = json.loads(Path("docs/data/decision.json").read_text(encoding="utf8"))
        if decision["batch_id"] != data["batch_id"]:
            raise ValueError("Decision batch mismatch")
        labels = dict(watch="关注", failed="失效", pending="等待样本", clear="正常", missing="资料不足")
        message += "\n\n## [全球资产决策研究](https://135-github.github.io/global-flow-radar/#/tab/macro?section=decision-center)\n"
        for row in decision["alerts"]:
            message += f"\n- {row['label']} · {labels[row['state']]} · {row['actual']}"
        for change in decision["changes"]:
            key = change["key"]
            kind = "warning" if change["after"] in ("watch","failed") else "notice"
            print(f"::{kind}::Decision {key} {change['before']} to {change['after']}")
        print("[review]", len(research["review"]["entries"]), "topics,", len(research["review"]["events"]), "changes")
    for notice in notices:
        print(notice)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf8") as f:
        print("## [数据可信度中心](https://135-github.github.io/global-flow-radar/#/tab/method)\n", message, file=f)
