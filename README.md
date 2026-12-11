# 全球资金雷达 · Global Flow Radar

一个专为长期稳健定投者打造的 **零服务器成本、手机与电脑随时打开** 的资金动向与全天候配置监控网页（托管于 GitHub Pages，由 GitHub Actions 每个交易日自动同步公开交易所数据）。

---

## 为什么做这个综合版？（吸收各大开源方案优点、补齐短板）

| 参考方案 | 优点 | 不足 | 本项目融合升级 |
| :--- | :--- | :--- | :--- |
| `national-team-etf-flow` | GitHub Pages 零成本托管、官方 ETF 份额净申赎算法扎实 | 只看 A 股宽基，缺美股/债市/黄金视角 | 延续零成本架构，扩展为 **A股 + 美股 + 中美债 + 黄金** 全景看板 |
| `FtShare_fincase` | 20 日量能异动雷达直观、UI 专业 | 需自备服务器常驻运维，外网访问不便 | 零外部依赖原生 SVG 图表，纯静态托管、手机秒开 |
| `etf-three-factor` | 量能 + 方向 + 份额三因子评分，支持历史持久化 | 偏命令行/邮件，新手不易落到调仓动作 | 可视化三因子雷达 + 内置**本地隐私全天候再平衡计算器** |
| `OpenBB + AKShare` | 跨市场全球数据覆盖全面 | 部署重、学习成本高 | 后台轻量集成 AKShare + Yahoo Finance 双源容错回退 |

---

## 四大核心模块

1. **总览 & A 股资金雷达**
   - 追踪沪深 300、中证 A500、上证 50、中证 500/1000、红利低波等核心 ETF 每日净申赎资金流与 20 日量能异动倍数；
   - 三因子评分辅助侦测疑似大资金 / 类国家队逆势托底信号。
2. **中美债市 & 全球行情**
   - 对比中美国债收益率曲线与 10 年期走势，自动给出 1–3 年 / 3–5 年 / 7–10 年债券久期控仓建议；
   - 同步标普 500、纳指 100、沪深 300、红利低波、黄金、美元指数与人民币汇率距 52 周高点回撤深度。
3. **我的全天候组合 & 再平衡计算器**
   - 纯前端运行，所有金额仅保存在你当前设备的浏览器 `localStorage`，**绝不上传任何服务器**；
   - 输入各板块金额和本次新投入预算，自动按“新资金优先补低配”算法分配（避免频繁卖限购 QDII 或触发 1.5% 短期赎回费）；
   - 内置「红利再投资 / A类低费 / 长债控仓」复利自查清单。
4. **开源优缺点对比 & 透明度说明**
   - 透明展示各数据源实时同步 / 回退状态与交易所匿名撮合边界。

---

## 3 分钟部署到你的 GitHub（免费、手机随时看）

### 第 1 步：新建 GitHub 仓库并上传代码
1. 登录 GitHub，点击右上角 `+` → `New repository`，新建一个公开仓库（例如命名为 `global-flow-radar`）。
2. 在本机项目目录下打开终端执行：
   ```bash
   git init
   git add .
   git commit -m "init: global flow radar dashboard"
   git branch -M main
   git remote add origin https://github.com/<你的GitHub用户名>/global-flow-radar.git
   git push -u origin main
   ```

### 第 2 步：开启 GitHub Pages（生成随时随地可打开的网址）
1. 进入你的仓库页面 → 点击顶部 **Settings** → 左侧菜单 **Pages**；
2. 在 **Build and deployment → Source** 选 `Deploy from a branch`；
3. **Branch** 选择 `main`，文件夹选择 **`/docs`**，点击 **Save**；
4. 等待约 1～2 分钟，页面顶部就会出现你的专属网址：  
   `https://<你的GitHub用户名>.github.io/global-flow-radar/`  
   直接发到微信收藏或添加到手机桌面主屏幕，就能随时随地像 App 一样打开！

### 第 3 步：确认自动更新（GitHub Actions）
1. 进入仓库顶部 **Actions** 标签页，确保工作流已启用；
2. 点击左侧 **Update Market & Fund Flow Data** → 右侧 **Run workflow** 可立即手动拉取一次最新真实行情；
3. 之后每个工作日会在 **北京时间 16:15（A股收盘）、21:30（交易所 ETF 份额公布后）、次日 06:00（美股收盘后）** 自动更新并推送最新数据。

---

## 本地调试

- 直接双击打开 `docs/index.html` 即可离线预览（内置 `docs/data/bundle.js` 兼容 `file://` 打开）；
- 如需在本机拉取实时数据：
  ```bash
  pip install -r requirements.txt
  python scripts/fetch_data.py
  ```
- 如需重新生成离线演示基准数据：
  ```bash
  python scripts/fetch_data.py --demo
  ```

> **免责声明**：本项目仅用于个人数据整理与投资纪律辅助，所有公开数据与量化提示均不构成投资建议。交易所盘口匿名撮合，宽基 ETF 份额变化仅作为资金动向侧面参考，不代表对特定买入主体的实时确认。
