// Generate a static site. Keep docs/ usable directly without npm, including the offline builder.
import { transform } from "esbuild";
import { rollup } from "rollup";
import { cpSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const options = { minify: true, charset: "utf8", target: "es2020", legalComments: "inline" };
const read = file => readFileSync("docs/" + file, "utf8").replace(/\r\n/g, "\n");
const write = (file, content) => writeFileSync("dist/" + file, content);
const hash = content => createHash("sha256").update(content).digest("hex").slice(0, 12);
// Keep each deferred panel in the same request as its controller. Raw docs and offline
// builds still use the complete index, with no second template to maintain.
const compact = html => html.replace(/<!--[\s\S]*?-->/g, "").replace(/\n[ \t]+/g, "\n").replace(/\n{2,}/g, "\n").trim();
const views = {"panel-radar":"signalRadar", "panel-macro":"macro", "panel-research":"strategyLab",
  "panel-calc":"wealthOs", "panel-sentinel":"sentinelCopilot", "symbol-detail-view":"symbolDetail", "explorer-view":"explorer"};
const fragments = new Map();
const html = readFileSync("src/index.html", "utf8").replace(/\r\n/g, "\n").replace(/<link rel="modulepreload"[^>]*>/g, "")
  .replace(/(<section class="(?:tab-panel|detail-view hidden)" id="([\w-]+)"[^>]*>)([\s\S]*?)\n      <\/section>/g,
    (original, tag, tab, body) => {
      if (!views[tab]) return original;
      const fragment = compact(body);
      if (!fragment.includes('class="panel-card') || /<\/?section\b|<script\b/i.test(fragment)) throw Error("Unexpected markup: " + tab);
      fragments.set(views[tab]+"View.js", {tab, fragment});
      return tag.slice(0,-1) + ' data-deferred><p role="status" class="chart-empty">正在加载…</p></section>';
    });
if (fragments.size !== Object.keys(views).length) throw Error("Unexpected panel count");
// Named blocks travel in their view's JS. Unnamed blocks are shared by
// the five tool panels. The offline preview uses the same CSS intact.
const panelStyles = new Map();
const cssSource = read("styles.css").replace(/\/\* @panels(?: (\w+))? \*\/([\s\S]*?)\/\* @endpanels \*\//g,
  (_, name="panels", block) => {
    if (block.includes("@panels")) throw Error("Nested panel styles: "+name);
    panelStyles.set(name,(panelStyles.get(name)||"") + block + "\n");
    return "";
  });
if (!panelStyles.has("panels") || /@(?:end)?panels/.test(cssSource)) throw Error("Unpaired panel CSS");
const minCss = async text => (await transform(text, {...options, loader:"css"})).code;
// app.css lives under assets/. Lazy panel styles are injected into the document
// and keep their page-relative URLs, including on project Pages subpaths.
const css = await minCss(cssSource.replaceAll("./art/", "../art/"));
const styles = new Map(await Promise.all([...panelStyles].map(async ([name,source])=>[name,
  `{const style = document.createElement("style");
    style.dataset.studio = ${JSON.stringify(name)};
    style.textContent = ${JSON.stringify(await minCss(source))};
    document.head.prepend(style);}`])));
const styleModule = "studio-panel-styles";
const bundle = await rollup({
  input: { "assets/main": "docs/js/main.js", "assets/workers/quant.worker": "docs/js/workers/quant.worker.js" },
  preserveEntrySignatures: false,
  plugins: [{
    name: "dashboard",
    resolveId(id) { if (id === styleModule) return id; },
    load(id) {
      if (id !== styleModule) return;
      return styles.get("panels");
    },
    transform(code, id) {
      const key = id.split(/[\\/]/).at(-1);
      const name = key.replace(/\.js$/, "");
      const rules = styles.get(name);
      if (rules) styles.delete(name);
      const view = fragments.get(key);
      if (!view && !rules) return;
      const shared = view?.tab.startsWith("panel-") ? "import "+JSON.stringify(styleModule)+";\n" : "";
      const source = shared + (rules || "") + "\n" + code;
      if (!view) return source;
      fragments.delete(key);
      return source + `\n{
        const host = document.querySelector("#${view.tab}[data-deferred]");
        if (host) {
          host.innerHTML = ${JSON.stringify(view.fragment)};
          host.removeAttribute("data-deferred");
        }
      }`;
    },
    async renderChunk(code) {
      return { code: (await transform(code, { ...options, format:"esm" })).code, map:null };
    },
  }],
});
// Merge the initial dependency graph so a cold page doesn't wait for a chain of imports.
const startup = new Set();
const output = await bundle.write({
  entryFileNames: chunk => chunk.name === "assets/main" ? "assets/main-[hash].js" : "[name].js",
  dir: "dist", format: "es", chunkFileNames: "assets/chunks/[name]-[hash].js",
  onlyExplicitManualChunks: true,
  manualChunks(id, { getModuleInfo, getModuleIds }) {
    if (!startup.size) {
      function visit(module) {
        if (startup.has(module)) return;
        startup.add(module);
        getModuleInfo(module).importedIds.forEach(visit);
      }
      visit([...getModuleIds()].find(file => file.endsWith("main.js") && getModuleInfo(file).isEntry));
    }
    if (startup.has(id)) return /[\\/](opening|data|format|markets)\.js$/.test(id) ? "opening" : "dashboard";
  },
});
await bundle.close();
const outputs = new Map(output.output.map(file => [file.fileName, file]));
const entry = [...outputs.keys()].find(name => /^assets\/main-[\w-]+\.js$/.test(name));
if (!entry) throw Error("Missing versioned main entry");
const eager = new Set();
function visit(path) {
  if (eager.has(path)) return;
  eager.add(path);
  outputs.get(path).imports.forEach(visit);
}
visit(entry);

if (fragments.size) throw Error("Unbound panels: " + [...fragments.keys()].join(", "));
styles.delete("panels");
if (styles.size) throw Error("Unbound styles: " + [...styles.keys()].join(", "));
// The entry and all imports back to it must resolve to one URL, including on upgrades.
const url = path => "./" + path + (path.endsWith(".css") ? "?v=" + hash(css) : "");
const opening = [...eager].find(path=>path.includes("/opening-"));
if (!opening || outputs.get(opening).imports.length) throw Error("Opening must have no blocking dependencies");
const preloads = '<script type="module" src="'+url(opening)+'" fetchpriority="high"></script>\n' +
  [...eager].filter(path=>path!==opening).map(path => '<link rel="modulepreload" href="' + url(path) + '">').join("\n");
// Load only the modules required for an explicit deep link, never on the overview.
const chapters = {funds:["fundDesk"],decision:["macroView","decisionView"],trust:["trustView"],daily_stock:["dailyStockView"],
  detail:["symbolDetailView"],explore:["explorerView"],calc:["wealthOsView","portfolio"],
  sentinel:["sentinelCopilotView"],research:["strategyLabView"],radar:["signalRadarView"],
  wealth:["macroView","wealthView"],hypothesis:["macroView","hypothesisView"],macro:["macroView"]};
const routeModules = {};
for (const [key,names] of Object.entries(chapters)) {
  const chunks = new Set();
  function include(file) {
    if (eager.has(file) || chunks.has(file)) return;
    chunks.add(file);
    outputs.get(file).imports.forEach(include);
  }
  for (const name of names) {
    const chunk = output.output.find(x=>x.name===name);
    if (!chunk) throw Error("Missing chapter " + name);
    include(chunk.fileName);
  }
  routeModules[key]=[...chunks].map(url);
}
const shell = compact(html)
  .replace("const routeModules = {};", "const routeModules = " + JSON.stringify(routeModules) + ";")
  .replace('href="./styles.css"', 'href="' + url("assets/app.css") + '"')
  .replace('src="./js/main.js"', 'src="' + url(entry) + '"')
  .replace("</head>", preloads + "\n</head>");
const revision = hash(shell);
const finder = output.output.find(x=>x.name==="sectionFinder").fileName;
const worker = read("sw.js")
  .replace(/const SHELL_CACHE = "[^"]+";/, 'const SHELL_CACHE = "gfr-shell-' + revision + '";')
  .replace(/"\.\/assets\/main(?:-[\w-]+)?\.js",(?:\s*"\.\/assets\/chunks\/(?:opening|sectionFinder)-[\w-]+\.js",)*/,
    [entry,opening,finder].map(path=>JSON.stringify(url(path))+",").join("\n  "))
  .replace(/"\.\/assets\/app\.css[^"]*"/, JSON.stringify(url("assets/app.css")));
if (!worker.includes(url(entry)) || !worker.includes(url("assets/app.css"))) throw Error("Service worker shell mismatch");
// Old cached HTML still points to main.js. Reopen the same route once with a fresh document.
const fallback = `const target = new URL(location.href);
if (target.searchParams.get("gfr") !== "${revision}") {
  target.searchParams.set("gfr", "${revision}");
  location.replace(target.href);
} else {
  import("./${entry.split("/").at(-1)}");
}
`;
write("assets/main.js",fallback);
write("assets/app.css", css);
write("index.html", shell);
write("sw.js", worker);
for (const path of ["favicon.svg", "manifest.json", "art", "briefs", "data", "ocr"]) {
  cpSync("docs/" + path, "dist/" + path, {recursive:true});
}

// Pages publishes docs/ directly. Commit only compiled frontend assets here;
// collector runs still publish their snapshots independently, with no Node build.
for (const root of ["dist", "docs"]) {
  const chunks = root + "/assets/chunks";
  if (root === "docs") {
    for (const path of [...outputs.keys(), "assets/app.css", "assets/main.js", "index.html", "sw.js"]) cpSync("dist/" + path, "docs/" + path);
  }
  for (const name of readdirSync(root + "/assets")) {
    if (/^main-[\w-]{8}\.js$/.test(name) && "assets/" + name !== entry) unlinkSync(root + "/assets/" + name);
  }
  for (const name of readdirSync(chunks)) {
    if (/^[\w.-]+-[a-zA-Z0-9_-]{8}\.js$/.test(name) && !outputs.has("assets/chunks/" + name)) unlinkSync(chunks + "/" + name);
  }
}
const jsSize = keys => [...keys].reduce((sum, path) => sum + Buffer.byteLength(outputs.get(path).code), 0);
const initial = Buffer.byteLength(shell + css) + jsSize(eager);
const total = initial + jsSize(outputs.keys()) - jsSize(eager) + readFileSync("dist/sw.js").length;
console.log({ initialBytes: initial, totalBytes: total, initialModules: eager.size, deferredPanels: Object.keys(views).length });
