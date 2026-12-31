# 基金工具研究笔记 · V30.1

这次从 49 个公开产品和开源项目中，找出能帮助场外基金用户作判断的操作。资料来自产品页、帮助中心和项目说明，范围包括相邻的个人账本工具。没有登录付费版逐项试用，也没有按营销文案给产品打分。表中最后一列是本项目的设计判断，包含已保留的做法和暂缓的方向。

## 哪些变化值得占用首页

| 使用情景 | 上一版的阻力 | 本次选择 | 检验办法 |
|---|---|---|---|
| 打开后想比较两只 | 要先找研究入口再切页 | 首页四个任务各自直达 | 点击后检查对应标签与收起焦点 |
| 同一指数有几只 | 长列表需要来回记数据 | 两列对齐、按方向切换，优先展示本机已持有份额 | 切换、互换、单样本、缺历史 |
| 两条线几乎重合 | 总回报图看不清细小差距 | 增加每百元差额和逐日查值 | 检查起点归零、交换后符号、触控与键盘 |
| 净值下跌 | 单看最大跌幅，不知道等了多久 | 低点到恢复原高点的自然日，未恢复单列 | 复核首次恢复日、多段回撤、期末未恢复 |
| 预算分完却买不了 | 计划金额与可投金额容易混用 | 当前、投后、目标并列，单列暂留 | 检查额度和暂停申购，不执行交易 |
| 上传长截图 | 同简称或缺代码可能覆盖错误份额 | 沿用逐行核对、撤销和本机保存 | 在隔离浏览器验证导入、撤销、刷新 |

## 取舍原则

优先完成在手机上一分钟内能解释清楚的任务。缺少准确数据的地方明确留白。公开市场资料和个人交易分开处理。暂不增加收益榜、自动下单、云端同步持仓或基于历史胜率的推荐。对照页只显示已有样本，是否可买以交易页核对为准。

## 场外基金与估值

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [天天基金](https://fund.eastmoney.com/compare/) | 同屏比较净值、分段业绩与定投表现 | 并排看一次投入和按月投入，统一截止日，分开两种收益口径 |
| [蛋卷基金](https://danjuanfunds.com/djmodule/value-center) | 把指数估值放回历史百分位中 | 保留估值区间，分位只描述过去的位置 |
| [乐咕乐股](https://www.legulegu.com/stockdata/shanghaiPE) | 说明指数估值的历史样本与计算范围 | 保留起止日期与样本数，不同指数不互相补缺 |
| [韭圈儿 FundDB](https://funddb.cn/indicators?tab=index) | 并列估值、股息率和盈利能力 | 保留多指标研究，不把低市盈率直接写成便宜 |
| [同花顺爱基金](https://fund.10jqka.com.cn/fundtools/) | 将常用基金工具集中在入口 | 改成一排四个入口，一个操作直接到对应面板 |
| [好买基金](https://www.howbuy.com/fundtool/compare.htm) | 在比较时并看持仓、集中度与分段表现 | 两列先对齐成本和风险，再从方向页查底层 |

## 底层持仓与重叠

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [Morningstar](https://www.morningstar.com/help-center/portfolio/stock-intersection) | 从不同基金找出重复出现的公司 | 保留穿透视角，披露不全时标明覆盖范围 |
| [ETF Research Center](https://box.etfrc.com/funds/overlap.php) | 区分重合标的数和重合权重 | 同指数多份额与底层公司重叠分别说明 |
| [InvestEngine](https://help.investengine.com/hc/en-gb/articles/31145087483933-How-to-Build-and-Customise-Your-DIY-Portfolio) | 搭建组合时核查投向 | 保留底层持仓入口，试算与实际交易分开 |
| [Stock Analysis](https://stockanalysis.com/tools/fund-holdings-overlap/tutorial/) | 从汇总重合度展开到共同持仓 | 同方向金额只作筛选线索，不声称底层全部重合 |
| [ETF Insider](https://etfinsider.co/) | 通过底层资产理解集中风险 | 保留组合穿透，不用基金数量代替分散程度 |

## 筛选与对照

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [justETF](https://www.justetf.com/en-be/tutorial/etf-search/detailed-comparison-of-etfs.html) | 详细比较按项目分组，可选择查看范围 | 把两只产品放在固定列，说明和备选列表展开再看 |
| [ETF.com](https://www.etf.com/tools/etf-comparison) | 并排查看两个代码对应的产品 | 一次只比较两只，切换时保持同一方向 |
| [Vanguard](https://investor.vanguard.com/tools-calculators/etf-fund-comparison-tool) | 可对照基金与 ETF 的成本 | 本平台只展示场外份额，费用与申购限制分行 |
| [Schwab](https://www.schwab.com/content/how-to-screen-mutual-funds) | 按类型和费用筛选基金 | 先锁定方向再比费，避免跨资产按低费率筛选 |
| [Fidelity](https://www.fidelity.com/calculators-tools/investing/search-compare-investments) | 从筛选结果进入对照 | 从同方向清单直接换入左列，不重复搜索 |
| [TradingView](https://www.tradingview.com/support/solutions/43000718745-how-to-use-filters-in-screener/) | 用可组合的筛选条件缩小范围 | 保留方向与年限，换一列不重置其余筛选 |
| [Koyfin](https://www.koyfin.com/help/mywatchlists/) | 按任务组织观察列表和列 | 把买入条件、风险、收益分层，减少重复说明 |
| [FINVIZ](https://finviz.com/knowledge-base/screener/getting-started-with-screener/introduction-to-screener) | 把筛选条件与结果联动 | 在当前面板换方向，不离开页面 |
| [Trackinsight](https://www.trackinsight.com/compare-etfs) | 提供 ETF 专用比较入口 | 首页直接打开比基金 |
| [extraETF](https://extraetf.com/en/etf-comparison) | 允许多只 ETF 并列看图表和成本 | 窄屏限制为两列，其余份额放入可切换清单 |

## 收益与风险

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [Curvo](https://curvo.eu/backtest/en/faq) | 用历史数据检验组合，说明回测局限 | 显示共同区间和数据缺口，不用其他基金替代短历史 |
| [PortfoliosLab](https://portfolioslab.com/tools/stock-comparison) | 并排展示增长与风险指标 | 收益与回撤使用同一对基金，同一条时间轴 |
| [testfol.io](https://testfol.io/guides/portfolio-backtester/) | 在回测前约定现金流和再平衡条件 | 月投明确计入多少期、何时投、是否扣费 |
| [Portfolio Charts](https://portfoliocharts.com/charts/drawdowns/) | 把跌幅和重回高点所用时间分开读 | 以逐日净值算最大回撤对应的低点到回本天数，未恢复时明确注明 |

## 导入、账本与隐私

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [Sharesight](https://help.sharesight.com/au/common-errors-when-bulk-importing-trades/) | 按失败原因查找批量导入问题 | 保留错误定位和逐条核对，不静默覆盖冲突行 |
| [Portfolio Performance](https://help.portfolio-performance.info/en/reference/file/import/csv-import/) | 在 CSV 导入时映射列与类型 | 先预览与校验，暂缓自动猜测陌生表头 |
| [Wealthfolio](https://github.com/wealthfolio/wealthfolio/blob/main/README.md) | 本地优先管理组合 | 保留本地文件和浏览器记录，研究只读通用快照 |
| [Ghostfolio](https://github.com/ghostfolio/ghostfolio) | 可自行托管，跟踪组合表现 | 保留可独立打开的版本，不增加账号依赖 |
| [Snowball Analytics](https://help.snowball-analytics.com/holdings-vs-transactions/) | 区分持仓快照和交易记录 | 导入快照不推算买入时间，复利使用真实现金流 |
| [Actual Budget](https://actualbudget.org/docs/transactions/importing/) | 利用交易标识匹配重复记录 | 仅凭简称不自动合并 A、C 份额 |
| [Monarch](https://help.monarch.com/hc/en-us/articles/4409682789908-Importing-Transactions-Manually) | 通过文件导出、编辑、再导入 | 保留备份、校对与恢复，避免修改原始凭证 |

## 投入与再平衡

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [Portfolio Optimizer](https://portfoliooptimizer.io/) | 通过接口计算组合指标 | 暂不接入外部持仓运算，优先使用浏览器内可复核的计算 |
| [Trading 212](https://helpcentre.trading212.com/hc/en-us/articles/30663577432477-Creating-a-Pie) | 用比例定义组合中的各个部分 | 试算同时给出金额和比例，保留预设和自主选择 |
| [M1](https://help.m1.com/en/articles/9332105-how-to-rebalance-your-m1-investment-account) | 以目标权重衡量再平衡 | 并列当前、投入后和目标，显示仍有多远 |
| [Betterment](https://www.betterment.com/advisors/resources/how-portfolio-rebalancing-works-to-manage-risk) | 将可用现金用于调节配置 | 先使用新增资金。限购或待核的金额单列暂留 |
| [Passiv](https://passiv.com/help/tutorials/how-to-rebalance-your-portfolio/) | 从目标配置推算需要调整的仓位 | 给出计划与可投差额，不自动卖出或下单 |

## 国内开源实践

| 公开来源 | 可以观察到的做法 | 本项目如何取舍 |
|---|---|---|
| [追基日报](https://github.com/LAOVA/fund-tracking-daily) | 将变化按日组织为易读摘要 | 保留观察复盘，避免在首页堆放滚动新闻 |
| [fundpeek](https://github.com/icpd/fundpeek) | 本地快照与命令行查询 | 保留离线读取和显式更新，个人金额不发到服务器 |
| [fund-radar](https://github.com/dazzlejc/fund-radar) | 查看基金历史走势 | 提供共同日期查值，避免读两张不同坐标图 |
| [自选基金助手](https://github.com/x2rr/funds) | 小窗口快速查看自选 | 手机首页用图标和短文字，减少入口高度 |
| [utools-fund](https://github.com/adams549659584/utools-fund) | 通过搜索缩短查基金路径 | 保留首页按名称和代码搜索，拼音别名先验证歧义 |
| [real-time-fund](https://github.com/hzm0321/real-time-fund/blob/main/README.md) | 利用重仓股观察基金表现 | 估算与正式净值区分，缺失净值不拿盘中估算填充 |
| [Funder](https://github.com/wangqm1993/Funder) | 区分结算进度和快照 | 保留批次与日期，公开资料核对期间仍能操作 |
| [ZFundPilot](https://github.com/Euzohn/ZFundPilot) | 围绕回撤看持有体验 | 支持拖动查看回撤路径，不由回撤触发买入指令 |
| [FundAssistant](https://github.com/YYDYPL/FundAssistant/blob/main/README.md) | 同时关注交易与费用 | 把年运作费与申赎费区分，避免重复扣除 |
| [fundviewer](https://github.com/ertuil/fundviewer) | 按时间范围切换历史趋势 | 保留一年、三年、五年，同一操作同步两列 |
| [fund_valuation_site](https://github.com/HxPigGroup/fund_valuation_site/blob/main/README.md) | 为行情提供备用来源 | 保留采集端校验，前端历史不一致时不画推测曲线 |
| [finance-tracker](https://github.com/williamlv/finance-tracker) | 对输入进行校验 | 保留预算边界及错误提示，空输入不记作零元 |
