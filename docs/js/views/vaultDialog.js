import { escHtml as h } from "../format.js";
import { today } from "../fundBook.js";
import {
  VAULT_FORMAT,
  decryptVaultPayload,
  encryptVaultPayload,
  isWebCryptoAvailable,
} from "../cryptoVault.js";
import { placeTool } from "./fundShelf.js";

/**
 * V34 Unified Encrypted Compounding Vault (.gfrvault.json)
 * Protects the entire local fund book (holdings, events, constitution, restraints, journal)
 * with PBKDF2-SHA256 + AES-256-GCM directly from the Fund Desk backup bar.
 */
export function openVaultDialog(host, trigger, store, onRestored) {
  const cryptoOk = isWebCryptoAvailable();
  const dialog = document.createElement("dialog");
  dialog.className = "fd-dialog cs-vault";
  dialog.setAttribute("aria-label", "加密复利档案（.gfrvault）");
  dialog.innerHTML = `<div class="fd-section-title"><h2>加密复利档案（AES-256）</h2><button type="button" class="ctrl-btn" data-v-close>收起</button></div>
    <p class="cs-lead">将本机持仓、复利流水、个人投资宪法与克制记录本合并加密为单个 <code>.gfrvault.json</code> 文件。口令仅在当前内存中使用，永不保存或上传。</p>
    ${cryptoOk ? "" : '<p class="cs-error">当前运行环境不支持 Web Crypto（请在 HTTPS 或 localhost 下使用加密档案）。</p>'}
    <section class="cs-vault-sec">
      <h3>1. 加密导出完整复利档案</h3>
      <label class="cs-field"><span>设置加密口令（至少 6 位，请妥善记住）</span>
        <input type="password" minlength="6" autocomplete="new-password" data-v-pass-enc placeholder="输入至少 6 位口令">
      </label>
      <div class="cs-actions"><button type="button" class="btn-primary" data-v-export ${cryptoOk ? "" : "disabled"}>加密导出 .gfrvault.json</button></div>
    </section>
    <section class="cs-vault-sec">
      <h3>2. 从加密档案恢复到本机</h3>
      <label class="cs-field"><span>选择之前导出的 .gfrvault.json 文件</span>
        <input type="file" accept=".json,.gfrvault,application/json" data-v-file ${cryptoOk ? "" : "disabled"}>
      </label>
      <label class="cs-field"><span>输入解密口令</span>
        <input type="password" autocomplete="current-password" data-v-pass-dec placeholder="输入导出时设置的口令">
      </label>
      <div class="cs-actions"><button type="button" class="ctrl-btn" data-v-import ${cryptoOk ? "" : "disabled"}>解密并恢复本机账本</button></div>
    </section>
    <p data-v-status role="status"></p>`;

  const q = (s) => dialog.querySelector(s);
  const statusEl = q("[data-v-status]");
  const setStatus = (msg, err = false) => {
    statusEl.textContent = msg;
    statusEl.className = err ? "cs-error" : "cs-r-verify";
  };

  q("[data-v-close]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();

  q("[data-v-export]").onclick = async () => {
    const pass = q("[data-v-pass-enc]").value;
    if (!pass || pass.length < 6) {
      setStatus("请设置至少 6 位加密口令。", true);
      return;
    }
    try {
      const bookJson = store.exportJSON();
      const envelope = await encryptVaultPayload(
        { kind: "gfr-fund-book-vault", exported_at: new Date().toISOString(), book: JSON.parse(bookJson) },
        pass
      );
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `长期复利档案-${today()}.gfrvault.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      store.markBackedUp();
      q("[data-v-pass-enc]").value = "";
      setStatus("已加密导出完整复利档案，并更新本机备份状态。");
      onRestored?.({ backedUpOnly: true });
    } catch (err) {
      setStatus(err.message || "加密导出失败。", true);
    }
  };

  q("[data-v-import]").onclick = async () => {
    const file = q("[data-v-file]").files?.[0];
    const pass = q("[data-v-pass-dec]").value;
    if (!file) {
      setStatus("请先选择 .gfrvault.json 文件。", true);
      return;
    }
    if (!pass) {
      setStatus("请输入解密口令。", true);
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.format !== VAULT_FORMAT) {
        throw new Error("不是有效的 gfr-vault-v1 加密档案文件。");
      }
      const decrypted = await decryptVaultPayload(parsed, pass);
      const nextBook =
        decrypted?.kind === "gfr-fund-book-vault" && decrypted.book
          ? decrypted.book
          : decrypted?.keys?.gfr_fund_book_v1
            ? JSON.parse(decrypted.keys.gfr_fund_book_v1)
            : null;
      if (!nextBook) {
        throw new Error("加密档案中未找到有效的长期复利账本数据。");
      }
      store.write(nextBook, { importing: true, checkpoint: true, track: false });
      q("[data-v-pass-dec]").value = "";
      setStatus("解密成功，已完整恢复持仓、复利流水、宪法与克制记录！");
      onRestored?.({ restored: true });
      setTimeout(() => {
        if (dialog.open) dialog.close();
      }, 900);
    } catch (err) {
      setStatus(err.message || "解密恢复失败，请核对口令或文件。", true);
    }
  };

  placeTool(dialog, host, trigger);
}
