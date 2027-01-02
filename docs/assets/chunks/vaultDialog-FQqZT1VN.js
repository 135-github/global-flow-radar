import{t as b,p as m}from"./fundDesk-GZfflWpV.js";import{e as y,V as k,d as g,i as h}from"./cryptoVault-Dn4ZXVNX.js";import"./opening-TSOxqUN-.js";import"./wealthOs-BLBSime9.js";import"../main-CYD5NdcK.js";function w(v,f,i,p){const n=h(),t=document.createElement("dialog");t.className="fd-dialog cs-vault",t.setAttribute("aria-label","加密复利档案（.gfrvault）"),t.innerHTML=`<div class="fd-section-title"><h2>加密复利档案（AES-256）</h2><button type="button" class="ctrl-btn" data-v-close>收起</button></div>
    <p class="cs-lead">将本机持仓、复利流水、个人投资宪法与克制记录本合并加密为单个 <code>.gfrvault.json</code> 文件。口令仅在当前内存中使用，永不保存或上传。</p>
    ${n?"":'<p class="cs-error">当前运行环境不支持 Web Crypto（请在 HTTPS 或 localhost 下使用加密档案）。</p>'}
    <section class="cs-vault-sec">
      <h3>1. 加密导出完整复利档案</h3>
      <label class="cs-field"><span>设置加密口令（至少 6 位，请妥善记住）</span>
        <input type="password" minlength="6" autocomplete="new-password" data-v-pass-enc placeholder="输入至少 6 位口令">
      </label>
      <div class="cs-actions"><button type="button" class="btn-primary" data-v-export ${n?"":"disabled"}>加密导出 .gfrvault.json</button></div>
    </section>
    <section class="cs-vault-sec">
      <h3>2. 从加密档案恢复到本机</h3>
      <label class="cs-field"><span>选择之前导出的 .gfrvault.json 文件</span>
        <input type="file" accept=".json,.gfrvault,application/json" data-v-file ${n?"":"disabled"}>
      </label>
      <label class="cs-field"><span>输入解密口令</span>
        <input type="password" autocomplete="current-password" data-v-pass-dec placeholder="输入导出时设置的口令">
      </label>
      <div class="cs-actions"><button type="button" class="ctrl-btn" data-v-import ${n?"":"disabled"}>解密并恢复本机账本</button></div>
    </section>
    <p data-v-status role="status"></p>`;const s=a=>t.querySelector(a),d=s("[data-v-status]"),l=(a,o=!1)=>{d.textContent=a,d.className=o?"cs-error":"cs-r-verify"};s("[data-v-close]").onclick=()=>t.close(),t.onclose=()=>t.remove(),s("[data-v-export]").onclick=async()=>{const a=s("[data-v-pass-enc]").value;if(!a||a.length<6){l("请设置至少 6 位加密口令。",!0);return}try{const o=i.exportJSON(),c=await y({kind:"gfr-fund-book-vault",exported_at:new Date().toISOString(),book:JSON.parse(o)},a),r=new Blob([JSON.stringify(c,null,2)],{type:"application/json"}),e=document.createElement("a");e.href=URL.createObjectURL(r),e.download=`长期复利档案-${b()}.gfrvault.json`,e.click(),setTimeout(()=>URL.revokeObjectURL(e.href),3e4),i.markBackedUp(),s("[data-v-pass-enc]").value="",l("已加密导出完整复利档案，并更新本机备份状态。"),p?.({backedUpOnly:!0})}catch(o){l(o.message||"加密导出失败。",!0)}},s("[data-v-import]").onclick=async()=>{const a=s("[data-v-file]").files?.[0],o=s("[data-v-pass-dec]").value;if(!a){l("请先选择 .gfrvault.json 文件。",!0);return}if(!o){l("请输入解密口令。",!0);return}try{const c=await a.text(),r=JSON.parse(c);if(r?.format!==k)throw new Error("不是有效的 gfr-vault-v1 加密档案文件。");const e=await g(r,o),u=e?.kind==="gfr-fund-book-vault"&&e.book?e.book:e?.keys?.gfr_fund_book_v1?JSON.parse(e.keys.gfr_fund_book_v1):null;if(!u)throw new Error("加密档案中未找到有效的长期复利账本数据。");i.write(u,{importing:!0,checkpoint:!0,track:!1}),s("[data-v-pass-dec]").value="",l("解密成功，已完整恢复持仓、复利流水、宪法与克制记录！"),p?.({restored:!0}),setTimeout(()=>{t.open&&t.close()},900)}catch(c){l(c.message||"解密恢复失败，请核对口令或文件。",!0)}},m(t,v,f)}export{w as openVaultDialog};
