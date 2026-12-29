// Keep the comparison set stable even if a quote update changes the sort order.
export function createDetailNavigation() {
  let previous = "", origin = null, stepping = "";
  const el = id => document.getElementById(id);
  const isList = hash => /^#\/tab\//.test(hash);

  function enter(hash, symbol, rows = []) {
    if (hash !== previous && hash !== stepping) {
      origin = null;
      if (isList(previous)) {
        const ids = rows.map(r => r.id);
        const node = rows.find(r => r.id === symbol)?.node;
        const wrap = node?.closest(".table-scroll");
        origin = {
          hash: previous, y: window.scrollY, x: window.scrollX,
          ids: node ? ids : [], symbol, offset: node?.getBoundingClientRect().top,
          wrap: wrap?.id, top: wrap?.scrollTop, left: wrap?.scrollLeft
        };
      }
    }
    previous = hash;
    stepping = "";
    if (origin) origin.symbol = symbol;
  }

  // Capture the filtered list before it hides. Bind controls only after the
  // corresponding view has mounted, including on the first deferred visit.
  function bind(symbol) {
    const button = el(symbol ? "btn-detail-back" : "btn-explorer-back");
    if (button) {
      button.textContent = origin ? "← 返回列表" : "← 全球行情";
      button.onclick = back;
    }
    if (!symbol) return;
    const stepper = el("detail-stepper");
    if (!stepper) return;
    const ids = origin?.ids || [];
    const index = ids.indexOf(symbol);
    stepper.hidden = index < 0 || ids.length < 2;
    if (stepper.hidden) return;
    el("detail-position").textContent = (index+1)+" / "+ids.length;
    for (const btn of stepper.querySelectorAll("[data-step]")) {
      const id = ids[index+Number(btn.dataset.step)];
      btn.disabled = !id;
      btn.title = id ? btn.textContent+" "+id : "已到列表边界";
      btn.onclick = () => {
        if (!id) return;
        stepping = "#/symbol/"+encodeURIComponent(id);
        location.replace(stepping);
      };
    }
  }

  function back() {
    if (origin) history.back();
    else location.replace("#/tab/global");
  }

  function leave(hash) {
    previous = hash;
    stepping = "";
    const saved = origin;
    origin = null;
    if (saved?.hash !== hash) return null;
    return () => {
      const wrap = saved.wrap && el(saved.wrap);
      if (wrap) {
        wrap.scrollTop = saved.top;
        wrap.scrollLeft = saved.left;
      }
      window.scrollTo({top:saved.y,left:saved.x,behavior:"instant"});
      if (!saved.ids.length) return;
      const node = [...document.querySelectorAll(".tab-panel.active [data-nav]")]
        .find(n=>n.dataset.nav===saved.symbol && n.getClientRects().length);
      if (!node) return;
      const delta = () => node.getBoundingClientRect().top-saved.offset;
      if (wrap) wrap.scrollTop += delta();
      if (Math.abs(delta()) > 1) window.scrollBy({top:delta(),behavior:"instant"});
      node.querySelector('a[href^="#/symbol/"]')?.focus({preventScroll:true});
    };
  }
  return { enter, bind, back, leave };
}
