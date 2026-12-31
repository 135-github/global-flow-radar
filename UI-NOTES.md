# 基金界面维护说明

本次界面调整沿用 23.4.0 的数据格式。手机优先显示一个结果，桌面通常并列两个，左右按钮每次移动一项。点「平铺」可对照全部匹配结果。所有交易状态都需要在实际销售渠道核对。

## 修改从哪里开始

| 内容 | 源文件 |
| --- | --- |
| 首页查找、清单、配组合、市场影响 | `docs/js/views/fundDesk.js` |
| 搜索匹配、左右移动、工具原位展开与焦点返回 | `docs/js/views/fundShelf.js` |
| 全站搜索 | `docs/js/views/commandPalette.js` |
| 单只检查、组合穿透及复利试算 | `docs/js/views/fundCheckView.js`、`compoundView.js`、`fundVisuals.js` |
| 页面样式 | `docs/styles.css` 中按模块标记的样式块 |
| 后台检查和数据校验 | `docs/js/autoUpdate.js`、`docs/js/data.js`、`docs/js/main.js` |
| 网站缓存与更新 | `docs/sw.js`、`scripts/build.mjs` |

## 更新行为

- 正式站在前台且联网时，每 3 分钟读取一次公开的 `data/sentinel.json`，比较批次标识。批次改变后再读取最新行情、历史和分析文件，核对时间顺序和批次完整性。网络异常时保留前一批，约 1 分钟后重试。
- 页面隐藏时暂停检查，回到前台按上次检查时间补查。打开工具或正在输入时暂缓替换。研究页的试算输入保留到切换页面。手动刷新和实时行情频率仍是独立操作。
- 支持 Service Worker 的浏览器约每 15 分钟检查页面资源更新。新版本接管后，未编辑且空闲的页面可以自动重载。已编辑的页面在下次打开时使用新版本。
- 以上时间是客户端检查频率。云端采集使用原有调度，基金净值仍受披露时间影响。个人单文件版维持断网可用，不主动下载新版。

## 构建与回归

依赖齐备后在仓库根目录运行以下命令。构建会重新生成 `docs/assets` 和入口引用，请勿直接修改生成文件。

```text
npm run build
node --test tests/test_frontend.mjs
python -m unittest discover -s tests -q
python scripts/verify_repo.py
python tests/browser_smoke.py
python scripts/build_preview.py
node --experimental-vm-modules tests/check_preview.mjs
```

`tests/browser_shelf.py` 覆盖多关键词、全角代码、触控、鼠标拖动、键盘、焦点回退和数据更新。自动更新测试仅在回环地址运行，以隔离浏览器模拟新批次。提交前检查公开产物中没有本机清单、截图或个人方案。
