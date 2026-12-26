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
    notices = []
    for entry in changes:
        key = entry["key"].replace("\n", "").replace("\r", "").replace("%", "%25")
        clear = entry["change"] == "resolved"
        label = "已恢复" if clear else ("沿用缓存" if entry["state"] == "cached" else "需复核")
        lines.append(f"- {label} · `{key}`")
        notices.append(f"::{'notice' if clear else 'warning'}::{key} {label}")
    return "\n\n".join(lines), notices


if __name__ == "__main__":
    failed = os.environ["JOB_STATUS"] != "success"
    data = {} if failed else json.loads(Path("docs/data/trust.json").read_text(encoding="utf8"))
    message, notices = summary(data, failed)
    for notice in notices:
        print(notice)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf8") as f:
        print("## [数据可信度中心](https://135-github.github.io/global-flow-radar/#/tab/method)\n", message, file=f)
