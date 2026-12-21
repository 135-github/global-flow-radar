"""Build a self-contained, offline HTML snapshot with native ES modules."""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def read(path):
    return path.read_text(encoding="utf-8")


def build():
    html = read(DOCS / "index.html")
    html = re.sub(r'<link rel="(icon|manifest)"[^>]*>', '', html)
    html = html.replace('<link rel="stylesheet" href="./styles.css" />',
                        "<style>" + read(DOCS / "styles.css") + "</style>")
    html = html.replace("</head>", """
<style>
#poll-interval-select, #btn-alert-retry, #btn-refresh, #sec-worker-config, #btn-detail-intraday-refresh,
[data-gran="1m"], [data-gran="5m"], [data-gran="15m"], [data-gran="60m"], [data-gran="4H"]
{ display: none !important; }
</style></head>""")
    imports = {}
    for path in sorted((DOCS / "js").rglob("*.js")):
        source = read(path)
        if path.name == "data.js":
            source = """
export function clearAnalyticsCache() {}
export async function loadMarketData() {
  const { latest, history } = window.snapshot;
  return { latest, history, isOfflineBundle: true, error: null };
}
export async function loadSymbolHistory(id) { return window.snapshot.series[id] || null; }
export async function loadAnalyticsData() { return window.snapshot.analytics; }
export async function loadMacroData() { return window.snapshot.macro || null; }
export async function loadPositioningData() { return window.snapshot.positioning || null; }
"""
        if path.name == "main.js":
            source = source.replace("  initWorkerConfigPanel();", "").replace("  initRealtimePoller();", "")
            source = source.replace("const yfSym = getYahooSymbolForItem(item);", "const yfSym = null;")
            source = source.replace('${errorMsg || "联网更新未完成"}，保留已通过校验的快照。', "仅供离线查看，实时行情与分钟线已停用。")
        def resolve(match):
            target = (path.parent / match[1]).resolve().relative_to(DOCS)
            return 'from "radar/' + target.as_posix() + '"'
        source = re.sub(r'from "([.][^"]+[.]js)"', resolve, source)
        imports["radar/" + path.relative_to(DOCS).as_posix()] = (
            "data:text/javascript;base64," + base64.b64encode(source.encode()).decode())
    data = DOCS / "data"
    snapshot = {key: json.loads(read(data / (key + ".json"))) for key in ("latest", "history", "analytics")}
    if (data / "macro.json").exists():
        snapshot["macro"] = json.loads(read(data / "macro.json"))
    if (data / "positioning.json").exists():
        snapshot["positioning"] = json.loads(read(data / "positioning.json"))
    snapshot["series"] = {f.stem: json.loads(read(f)) for f in (data / "history").glob("*.json")}
    payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    scripts = ('<script>window.snapshot=' + payload + ';</script>'
               '<script type="importmap">' + json.dumps({"imports": imports}) + '</script>'
               '<script type="module">import "radar/js/main.js";</script>')
    html = html.replace('<script type="module" src="./js/main.js"></script>', scripts)
    html = html.replace("跨市场资金流、宏观流动性、量化研究与个人财富 OS", "离线快照").replace("等待检测", "离线快照")
    (ROOT / "Global-Flow-Radar-9.0.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build()
