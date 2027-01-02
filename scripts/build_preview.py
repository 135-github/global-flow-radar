"""Build a self-contained, gzip-compressed offline HTML snapshot with native ES modules."""
import base64
import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
RELEASE = "30.1.0"


def read(path):
    return path.read_text(encoding="utf-8")


def minify_css(css):
    """Safely strip CSS block comments and redundant line indentation/blank lines."""
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    lines = [line.strip() for line in css.splitlines() if line.strip()]
    return "\n".join(lines)


def inline_art(css):
    # A file:// preview has no supporting folder or font service.
    def embed(match):
        filename = match[1]
        mime = "font/woff2" if filename.endswith(".woff2") else "image/webp" if filename.endswith(".webp") else "image/svg+xml"
        content = base64.b64encode((DOCS / "art" / filename).read_bytes()).decode("ascii")
        return f'url("data:{mime};base64,{content}")'

    return re.sub(r'url\("./art/([a-z-]+\.(?:svg|woff2|webp))"\)', embed, css)


def build(output_path=None):
    html = read(ROOT / "src" / "index.html")
    html = re.sub(r'<link rel="(icon|manifest|modulepreload)"[^>]*>\s*', "", html)
    html = re.sub(r'<script data-gfr-prefetch>[\s\S]*?</script>\s*', "", html)
    html = html.replace(
        '<link rel="stylesheet" href="./styles.css" />',
        "<style>" + minify_css(inline_art(read(DOCS / "styles.css"))) + "</style>",
    )
    html = html.replace(
        "</head>",
        """
<style>
label[for="poll-interval-select"], #poll-interval-select, #btn-alert-retry, #btn-refresh, #sec-worker-config, #btn-detail-intraday-refresh,
[data-gran="1m"], [data-gran="5m"], [data-gran="15m"], [data-gran="60m"], [data-gran="4H"]
{ display: none !important; }
</style></head>""",
    )

    imports = {}
    for path in sorted((DOCS / "js").rglob("*.js")):
        source = read(path)
        if path.name == "data.js":
            source = """
export function clearAnalyticsCache() {}
export function loadCachedMarketData() { return null; }
export function validateBatch(pack) {
  const { latest, history } = pack || {};
  return Boolean(latest?.batch_id && history?.batch_id && latest.batch_id === history.batch_id);
}
export async function loadMarketData() {
  const { latest, history } = window.snapshot;
  return { latest, history, analytics: window.snapshot.analytics, isOfflineBundle: true, error: "离线查看模式，实时行情与分钟线已停用。" };
}
export async function loadSymbolHistory(id) { return window.snapshot.series[id] || null; }
export async function loadAnalyticsData() { return window.snapshot.analytics; }
export async function loadMacroData() { return window.snapshot.macro || null; }
export async function loadPositioningData() { return window.snapshot.positioning || null; }
export async function loadSentinelData() { return window.snapshot.sentinel || null; }
export async function loadBriefsIndex() { return window.snapshot.briefs || { schema_version: 1, count: 0, items: [] }; }
export async function loadAuditLog() { return window.snapshot.audit_log || null; }
export async function loadInstitutionsData() { return window.snapshot.institutions || null; }
export async function loadLongHistory(id) { return (window.snapshot.long_series || {})[id] || null; }
export async function loadDecision() { return window.snapshot.decision || null; }
export async function loadWealth() { return window.snapshot.wealth || null; }
export async function loadTrust() { return window.snapshot.trust || null; }
export async function loadDiscovery() { return window.snapshot.discovery || null; }
export async function loadDiscoveryDaily() { return window.snapshot.discovery_daily || null; }
export async function loadDailyStock() { return window.snapshot.daily_stock || null; }
export async function loadPolicyCompassData() { return window.snapshot.policy_compass || null; }
"""
        if path.name == "main.js":
            source = source.replace("  initWorkerConfigPanel();", "").replace("  setTimeout(() => initRealtimePoller(), 350);", "")
        if path.name == "symbolDetailView.js":
            source = source.replace("const yfSym = getYahooSymbolForItem(item);", "const yfSym = null;")

        def resolve(match):
            target = (path.parent / match[1]).resolve().relative_to(DOCS)
            return 'from "radar/' + target.as_posix() + '"'

        def resolve_dyn(match):
            target = (path.parent / match[1]).resolve().relative_to(DOCS)
            return 'import("radar/' + target.as_posix() + '")'

        source = re.sub(r'from "([.][^"]+[.]js)"', resolve, source)
        source = re.sub(r'import\("([.][^"]+[.]js)"\)', resolve_dyn, source)
        imports["radar/" + path.relative_to(DOCS).as_posix()] = (
            "data:text/javascript;base64," + base64.b64encode(source.encode("utf-8")).decode("ascii")
        )

    data = DOCS / "data"
    snapshot = {key: json.loads(read(data / (key + ".json"))) for key in ("latest", "history", "analytics")}
    for extra in ("macro", "positioning", "institutions", "sentinel", "audit_log", "policy_compass", "discovery", "discovery_daily", "daily_stock", "trust", "wealth", "decision"):
        f = data / f"{extra}.json"
        if f.exists():
            snapshot[extra] = json.loads(read(f))
    briefs_idx = DOCS / "briefs" / "index.json"
    if briefs_idx.exists():
        snapshot["briefs"] = json.loads(read(briefs_idx))
    snapshot["series"] = {f.stem: json.loads(read(f)) for f in sorted((data / "history").glob("*.json"))}
    snapshot["long_series"] = {
        f.name.removesuffix(".col.json"): json.loads(read(f))
        for f in sorted((data / "history_long").glob("*.col.json"))
    }

    payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    gz_b64 = base64.b64encode(gzip.compress(payload.encode("utf-8"), compresslevel=9)).decode("ascii")

    ocr = base64.b64encode((DOCS / "ocr" / "reader.bin").read_bytes()).decode("ascii")
    bootstrap = (
        '<script type="application/octet-stream" id="fund-ocr-data">' + ocr + '</script>'
        '<script type="text/plain" id="fund-ocr-license">' + read(DOCS / "ocr" / "NOTICES.txt") + '</script>'
        '<script>window.__SNAP_GZ__="' + gz_b64 + '";</script>'
        '<script type="importmap">' + json.dumps({"imports": imports}, separators=(",", ":")) + "</script>"
        '<script type="module">'
        'async function _u(b){const s=atob(b),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);'
        'if(typeof DecompressionStream==="undefined")throw new Error("请使用支持 DecompressionStream 的现代浏览器打开离线快照");'
        'const t=await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip"))).text();return JSON.parse(t);}'
        'window.snapshot=await _u(window.__SNAP_GZ__);delete window.__SNAP_GZ__;'
        'await import("radar/js/main.js");'
        "</script>"
    )
    html = html.replace('<script type="module" src="./js/main.js"></script>', bootstrap)
    html = html.replace("Global Flow Radar OS 全栈跨市场研究与个人财富终端", "离线快照").replace("等待检测", "离线快照")

    out = Path(output_path) if output_path else (ROOT / f"Global-Flow-Radar-{RELEASE}.html")
    out.write_text(html, encoding="utf-8")
    raw_kb = len(payload.encode("utf-8")) / 1024
    gz_kb = len(gz_b64) / 1024
    out_kb = out.stat().st_size / 1024
    print(f"Built {out.name}: {out_kb:.1f} KB (snapshot JSON {raw_kb:.1f} KB -> gzip+b64 {gz_kb:.1f} KB, -{100 * (1 - gz_kb / raw_kb):.1f}%)")
    return out


if __name__ == "__main__":
    build()
