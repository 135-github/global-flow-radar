"""Compare two static sites on the same data with cold browser contexts and fixed local latency."""
import argparse
import gzip
import json
import mimetypes
import statistics
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

INIT = """
localStorage.setItem('gfr_v3_disclaimer_ok','1');
localStorage.setItem('gfr_v4_poll_ms','0');
const ready = new MutationObserver(() => {
  if (!document.querySelector('#trend-canvas .price-trace') || !document.querySelector('#market-pulse')?.textContent) return;
  ready.disconnect();
  requestAnimationFrame(() => requestAnimationFrame(() => window.radarReady = performance.now()));
});
ready.observe(document, {subtree:true,childList:true});
"""
MEASURE = r"""
async () => {
  const code = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')
    .filter(e=>/\.(js|css)$/.test(new URL(e.name).pathname))];
  if (code.length < 3 || code.some(e=>!e.decodedBodySize)) throw Error("Incomplete resource timing");
  const stats = {ready:Math.round(window.radarReady), code:code.reduce((s,e)=>s+e.decodedBodySize,0),
                 gzip:code.reduce((s,e)=>s+e.encodedBodySize,0), requests:code.length};
  const flip = async (tab) => {
    const start=performance.now();
    const changed=new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
    document.querySelector('#tab-'+tab).click();
    await changed;
    if (!document.querySelector('#panel-'+tab+'.active')) throw Error('wrong tab');
    if(tab==='etf' && document.querySelectorAll('.coverage-list [data-fund]').length!==17) throw Error('missing ETF disclosure rows');
    return performance.now()-start;
  };
  const times=[];
  const frames=[];
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  for(let i=0;i<4;i++) {
    for (const tab of ['etf','overview']) {
      await nextFrame();
      const start = performance.now();
      times.push(await flip(tab));
      await nextFrame();
      frames.push(performance.now() - start);
    }
  }
  stats.switchMs=+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(2);
  stats.frameMs=+(frames.reduce((a,b)=>a+b,0)/frames.length).toFixed(2);
  return stats;
}
"""


FILTER = """
async () => {
  const field = document.querySelector('#v12-radar-search');
  const durations = [], frames = [];
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  for (const query of ['S', 'SP','SPY','','Q','QQ','QQQ','', '5','51','510','5103','510300','']) {
    await frame();
    const start = performance.now();
    field.value = query;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    durations.push(performance.now()-start);
    if (['SPY','510300','QQQ'].includes(query) &&
        !document.querySelector('#v12-radar-tbody [data-radar-sym="'+query+'"]')) throw Error(query);
    await frame();
    frames.push(performance.now()-start);
  }
  const mean = arr => +(arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(2);
  return {filterMs:mean(durations),filterFrameMs:mean(frames)};
}
"""


def assets(root):
    files = {}
    for path in root.rglob('*'):
        if path.is_file():
            raw = path.read_bytes().replace(b'\r\n', b'\n') if path.suffix in ('.js', '.html', '.css') else path.read_bytes()
            files[path.relative_to(root).as_posix()] = raw
    files[''] = files['index.html']
    return files


def measure(browser, url, width, startup_only=False):
    context = browser.new_context(viewport={'width': width, 'height': 900 if width > 700 else 844}, service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page.add_init_script(INIT)
    try:
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("window.radarReady > 0", timeout=15000)
        if startup_only:
            assert not errors, errors
            row = page.evaluate("""() => ({
              ready: Math.round(window.radarReady),
              chartRequests: performance.getEntriesByType('resource')
                .filter(entry=>new URL(entry.name).pathname.endsWith('/history/000001.json')).length
            })""")
            assert row["chartRequests"] == 1, row
            return row
        row = page.evaluate(MEASURE)
        page.evaluate("location.hash='#/tab/radar'")
        page.wait_for_function("document.querySelector('#v12-scan-progress')?.textContent.includes('52/52')", timeout=15000)
        row.update(page.evaluate(FILTER))
        assert not errors, errors
        return row
    finally:
        context.close()


def run(base, trial, channel, rounds, lag, *, rate=0, startup_only=False, widths=(1440, 390)):
    files = [assets(base), assets(trial)]
    for name in ('data/latest.json', 'data/history.json', 'data/analytics.json'):
        assert json.loads(files[0][name]) == json.loads(files[1][name]), "Different datasets"
    results = {'batch': json.loads(files[0]['data/latest.json'])['batch_id'], 'latency_ms': lag, 'kib_s_per_connection': rate, 'runs': {}}
    payloads = {'/'+str(i)+'/'+path: gzip.compress(data, compresslevel=6)
                for i, group in enumerate(files) for path, data in group.items()}

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        disable_nagle_algorithm = True
        def log_message(self, *_):
            pass

        def do_GET(self):
            name = self.path.split('?')[0]
            if name not in payloads:
                return self.send_error(404)
            if lag:
                time.sleep(lag / 1000)
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(name or 'index.html')[0] or 'text/html')
            self.send_header('Content-Length', str(len(payloads[name])))
            self.send_header('Content-Encoding', 'gzip')
            self.end_headers()
            try:
                if rate:
                    block = max(1, rate * 1024 // 50)
                    payload = payloads[name]
                    for start in range(0, len(payload), block):
                        data = payload[start:start + block]
                        time.sleep(len(data) / (rate * 1024))
                        self.wfile.write(data)
                else:
                    self.wfile.write(payloads[name])
            except ConnectionError:
                # A context may close with a deferred resource still in flight.
                self.close_connection = True

    ThreadingHTTPServer.request_queue_size = 64
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel=channel, headless=True)
        results['browser'] = channel + ' ' + browser.version
        try:
            for width in widths:
                sets = [[], []]
                for i in range(rounds):
                    for k in (i % 2, 1 - i % 2):
                        url = f'http://127.0.0.1:{server.server_port}/{k}/'
                        sets[k].append(measure(browser, url, width, startup_only))
                medians = [{key: statistics.median(row[key] for row in group) for key in group[0]} for group in sets]
                results['runs'][width] = {'medians': medians, 'samples': sets}
                print(width, medians, flush=True)
        finally:
            browser.close()
            server.shutdown()
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("baseline", type=Path)
    parser.add_argument("--site", type=Path, default=Path("dist"))
    parser.add_argument("--channel", default="chrome")
    parser.add_argument("--rounds", type=int, default=5)
    parser.add_argument("--latency", type=int, default=60)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--rate", type=int, default=0, help="KiB/s per connection, 0 means unlimited")
    parser.add_argument("--startup-only", action="store_true")
    parser.add_argument("--widths", type=int, nargs="+", default=[1440, 390])
    args = parser.parse_args()
    result = run(args.baseline, args.site, args.channel, args.rounds, args.latency,
                 rate=args.rate, startup_only=args.startup_only, widths=args.widths)
    if args.output:
        args.output.write_text(json.dumps(result, indent=2), encoding="utf-8")
