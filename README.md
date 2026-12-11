# 全球资金雷达 · Global Flow Radar (v2)

零服务器、纯静态托管于 GitHub Pages 的跨市场金融数据与资金流终端。覆盖 **A 股核心宽基 ETF 份额与量能**、**中美主权国债收益率曲线与利差**、**全球跨市场 52 周回撤**，以及 **本地浏览器隐私运行的资产配置比例计算器**。

---

## 核心特性与工程设计

- **数据真实性优先（Zero Fabrication）**
  - 禁止任何编造或演示种子数据进入线上分支；CI 中启用 `--strict` 守卫，检测到种子标记或全部上游数据源失败时自动中断，绝不覆盖有效数据。
  - 所有缺失字段统一为 `null`（前端渲染为 `—`），杜绝硬编码默认值（如中债缺失绝不伪造利率、份额缺失绝不输出 `0.00` 净流入、外汇不伪造量能比）。
  - 单日异常跳变校验：价格变动 `> 15%`、国债收益率跳变 `> 50bp`、ETF 份额变动 `> 20%` 自动标记异常并阻断误导性评分。
  - 全局状态遵循“木桶原则”（取全部模块中最差状态：`全部正常` / `部分降级` / `离线快照` / `数据暂缺`），每个图表和表格页脚明确标注数据来源与截止时间。
- **交易所级交互与移动端体验**
  - 深色默认（`#0B0E11` / `#161A1E` / `#F0B90B`）与浅色双主题，支持「红涨绿跌 / 绿涨红跌」实时切换并同步重绘全部图表。
  - 零外部 CDN 依赖的原生交互式 SVG 图表（支持鼠标/触屏十字光标、悬浮提示、`1M / 3M / 6M / 1Y` 区间切换、中美 10Y 同轴与利差双视图、缺失日期自动留白）。
  - 顶部行情滚动条、全列可点击排序、关键字搜索过滤、每行 20 日迷你走势线、首列冻结适配 375px 移动端。
  - 原生 ES Modules 分层架构（`docs/js/data.js`、`format.js`、`charts.js`、`components.js`、`main.js`），无需构建工具；支持 PWA `manifest.json` 添加到手机主屏幕。
- **合规与克制表达**
  - 全站采用客观数值与对称状态区间描述，不含具体基金代码推荐或买卖指令；页脚常驻免责声明，首次访问展示使用须知确认弹窗。

---

## `docs/data/latest.json` Schema 示例（占位符，不含编造行情）

```json
{
  "meta": {
    "generated_at": "YYYY-MM-DDTHH:MM:SS+08:00",
    "trade_date": "YYYY-MM-DD",
    "is_demo_seed": false,
    "global_status": "ok | degraded | missing",
    "status_summary": "状态说明",
    "degraded_modules": [],
    "sources": {
      "cn_etf": { "name": "数据源", "status": "ok|fallback|stale|missing", "as_of": "YYYY-MM-DD", "fetched_at": "..." },
      "bonds":  { "name": "数据源", "status": "ok|fallback|stale|missing", "as_of": "YYYY-MM-DD", "fetched_at": "..." },
      "global": { "name": "数据源", "status": "ok|fallback|stale|missing", "as_of": "YYYY-MM-DD", "fetched_at": "..." }
    }
  },
  "overview": {
    "cn_etf_total_net_flow_yi": null,
    "cn_etf_anomaly_count": 0,
    "cn_10y_yield": null,
    "us_10y_yield": null,
    "us_cn_spread_bp": null,
    "us_10y_2y_bp": null,
    "market_signals": []
  },
  "cn_etfs": [
    {
      "code": "510300",
      "name": "示例ETF",
      "index_tracked": "沪深300",
      "category": "大盘宽基",
      "exchange": "SSE",
      "as_of": "YYYY-MM-DD",
      "price": null,
      "change_pct": null,
      "turnover_yi": null,
      "avg20_turnover_yi": null,
      "volume_ratio": null,
      "shares_yi": null,
      "shares_as_of": null,
      "share_diff_yi": null,
      "net_flow_yi": null,
      "three_factor_score": null,
      "signal": "数据不足",
      "signal_level": "missing",
      "anomaly": null,
      "sparkline": []
    }
  ],
  "bonds": {
    "cn_curve": [],
    "us_curve": [],
    "spreads": { "us_cn_10y_bp": null, "us_10y_2y_bp": null, "cn_10y_2y_bp": null },
    "regime_notes": []
  },
  "global_markets": []
}
```

---

## 本地运行与测试

1. **运行单元测试**：
   ```bash
   python -m unittest discover -s tests -v
   # 或安装 pytest 后运行
   pytest tests/ -v
   ```
2. **拉取实时公开数据**：
   ```bash
   pip install -r requirements.txt
   python scripts/fetch_data.py
   ```
3. **本地预览网页**（因采用原生 ES Modules，请通过本地 HTTP 服务打开）：
   ```bash
   python -m http.server 8000 --directory docs
   # 浏览器访问 http://127.0.0.1:8000
   ```

---

## 开源致谢与参考设计

本项目在思路设计上吸收了以下优秀开源社区实践，并针对零服务器静态部署与多市场融合做了重构：
- `akfamily/akshare`：中文金融公开数据接口生态
- `OpenBB-finance/OpenBB`：跨市场研究终端视野
- `national-team-etf-flow`：GitHub Actions + Pages 零成本静态定时托管思路
- `FtShare_fincase` & `etf-three-factor`：20 日量能异动比与多因子综合观测框架
- 美债官方曲线来源：FRED (Federal Reserve Bank of St. Louis) 公开 CSV；全球行情来源：Yahoo Finance

> **免责声明**：本项目仅用于公开金融数据的聚合学习与研究，不构成任何证券投资咨询、收益承诺或买卖建议。
