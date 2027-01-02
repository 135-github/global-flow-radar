/**
 * Global Flow Radar V9.0 — Zero-Knowledge End-to-End Encrypted Vault (Web Crypto API)
 * Uses native PBKDF2-SHA256 (200,000 iterations) + AES-256-GCM (16B salt, 12B IV, 128-bit auth tag).
 * Zero external libraries, zero CDN, works in modern HTTPS/localhost browsers and Node 20+.
 * Passphrases and optional GitHub Gist PATs are NEVER persisted to localStorage.
 */

export const VAULT_FORMAT = "gfr-vault-v1";
export const PERSONAL_SCHEMA = "gfr-personal-v1";
export const PBKDF2_ITERATIONS = 200000;
export const VAULT_GIST_FILENAME = "gfr_vault.gfrvault.json";

export const PERSONAL_STORAGE_KEYS = [
  "gfr_fund_book_v1",
  "gfr_fund_book_v1_backup_meta",
  "gfr_wealth_lots_v1",
  "gfr_wealth_ips_v1",
  "gfr_wealth_journal_v1",
  "gfr_v14_payday_targets_v1",
  "gfr_v15_strategy_lab_v1",
  "gfr_v17_life_plan_v1",
  "gfr_sentinel_rules_v1",
  "gfr_v12_radar_prefs_v1",
  "gfr_portfolio_v1",
  "gfr_calc_v3",
  "gfr_watch_groups_v5",
  "gfr_v3_watchlist",
  "gfr_v3_alerts",
  "gfr_drawings_v1",
  "gfr_macro_custom_v1",
  "gfr_v4_kline_indicators",
  "gfr_v3_theme",
  "gfr_v3_scheme",
  "gfr_v3_density",
];

const PERSONAL_KEY_SET = new Set(PERSONAL_STORAGE_KEYS);

export function isWebCryptoAvailable() {
  return Boolean(
    typeof globalThis !== "undefined" &&
      globalThis.crypto &&
      globalThis.crypto.subtle &&
      typeof globalThis.crypto.getRandomValues === "function"
  );
}

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof btoa === "function") {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < arr.length; i += chunk) {
      bin += String.fromCharCode(...arr.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(arr).toString("base64");
  }
  throw new Error("当前运行环境不支持 Base64 编码");
}

export function base64ToBytes(b64) {
  if (typeof b64 !== "string" || !b64.trim()) {
    throw new Error("密文字段格式无效");
  }
  const clean = b64.trim();
  if (typeof atob === "function") {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(clean, "base64"));
  }
  throw new Error("当前运行环境不支持 Base64 解码");
}

async function deriveAesGcmKey(passphrase, saltBytes, iterations) {
  const subtle = globalThis.crypto.subtle;
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Encrypt any JSON-serializable object into a zero-knowledge gfr-vault-v1 envelope.
 */
export async function encryptVaultPayload(plainObj, passphrase, options = {}) {
  if (!isWebCryptoAvailable()) {
    throw new Error("当前页面不支持 Web Crypto（请在 HTTPS 或 localhost 环境下使用 AES-256-GCM 加密）");
  }
  if (typeof passphrase !== "string" || passphrase.length < 6) {
    throw new Error("加密口令长度至少需要 6 位字符");
  }
  const iterations = Math.max(10000, Math.min(1000000, Number(options.iterations) || PBKDF2_ITERATIONS));
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesGcmKey(passphrase, salt, iterations);
  const plainBytes = new TextEncoder().encode(JSON.stringify(plainObj));
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv, tagLength: 128 },
    key,
    plainBytes
  );

  return {
    format: VAULT_FORMAT,
    kdf: "PBKDF2-SHA256",
    iterations,
    cipher: "AES-256-GCM",
    salt_b64: bytesToBase64(salt),
    iv_b64: bytesToBase64(iv),
    ct_b64: bytesToBase64(new Uint8Array(cipherBuf)),
    created_at: new Date().toISOString(),
  };
}

/**
 * Verify and decrypt a gfr-vault-v1 envelope back into the original JS object.
 */
export async function decryptVaultPayload(vaultObj, passphrase) {
  if (!isWebCryptoAvailable()) {
    throw new Error("当前页面不支持 Web Crypto（请在 HTTPS 或 localhost 环境下解密）");
  }
  if (!vaultObj || typeof vaultObj !== "object") {
    throw new Error("保险箱密文文件格式无效");
  }
  if (vaultObj.format !== VAULT_FORMAT || vaultObj.cipher !== "AES-256-GCM") {
    throw new Error("无法识别的保险箱版本（仅支持 gfr-vault-v1 / AES-256-GCM）");
  }
  if (typeof passphrase !== "string" || !passphrase.length) {
    throw new Error("请输入解密口令");
  }
  const iterations = Number(vaultObj.iterations);
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 2000000) {
    throw new Error("密钥派生迭代次数异常，拒绝解密");
  }

  let salt;
  let iv;
  let ct;
  try {
    salt = base64ToBytes(vaultObj.salt_b64);
    iv = base64ToBytes(vaultObj.iv_b64);
    ct = base64ToBytes(vaultObj.ct_b64);
  } catch (_) {
    throw new Error("密文 Base64 编码损坏");
  }
  if (salt.length < 12 || iv.length !== 12 || ct.length < 16) {
    throw new Error("密文参数长度不合法");
  }

  const key = await deriveAesGcmKey(passphrase, salt, iterations);
  let plainBuf;
  try {
    plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      key,
      ct
    );
  } catch (_) {
    throw new Error("口令错误或密文已被篡改，AES-GCM 认证解密失败");
  }

  try {
    const text = new TextDecoder().decode(new Uint8Array(plainBuf));
    return JSON.parse(text);
  } catch (_) {
    throw new Error("解密后内容不是有效的 JSON 结构");
  }
}

/**
 * Collect all whitelisted personal localStorage entries into a portable payload.
 */
export function collectLocalPersonalData(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const keys = {};
  let presentCount = 0;
  if (storage) {
    for (const k of PERSONAL_STORAGE_KEYS) {
      try {
        const val = storage.getItem(k);
        if (val != null) {
          keys[k] = val;
          presentCount += 1;
        }
      } catch (_) {}
    }
  }
  return {
    schema: PERSONAL_SCHEMA,
    exported_at: new Date().toISOString(),
    key_count: presentCount,
    keys,
  };
}

const RECORD_ARRAY_KEYS = new Set([
  "gfr_wealth_lots_v1",
  "gfr_wealth_journal_v1",
  "gfr_portfolio_v1",
  "gfr_v3_alerts",
  "gfr_sentinel_rules_v1",
]);

function safeParseJson(v) {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch (_) {
    return null;
  }
}

function recordKey(item, storageKey) {
  if (item && typeof item === "object") {
    if (item.id) return `id:${item.id}`;
    if (storageKey === "gfr_wealth_lots_v1") {
      return `tx:${item.date || ""}|${item.type || ""}|${item.assetKey || item.symbol || ""}|${item.shares || 0}|${item.unitPrice || 0}`;
    }
    if (storageKey === "gfr_wealth_journal_v1") {
      return `jrn:${item.date || ""}|${item.title || ""}|${item.assetRef || ""}`;
    }
    if (storageKey === "gfr_v3_alerts") {
      return `al:${item.symbol || ""}|${item.op || ""}|${item.value || ""}`;
    }
  }
  return JSON.stringify(item);
}

function recordTimestamp(item) {
  if (!item || typeof item !== "object") return "";
  return String(item.updated_at || item.created_at || item.date || "");
}

/**
 * V17.0 Conflict-Free CRDT-style 3-way merge of two gfr-personal-v1 payloads (e.g. mobile + desktop).
 * Unions records by canonical ID/fingerprint and resolves same-ID edits via deterministic Last-Write-Wins.
 */
export function mergePersonalRecordsCrdt(localPayload, remotePayload) {
  const locKeys = localPayload?.keys || {};
  const remKeys = remotePayload?.keys || {};
  const locTs = String(localPayload?.exported_at || "");
  const remTs = String(remotePayload?.exported_at || "");
  const mergedKeys = {};
  let addedLots = 0;
  let addedJournals = 0;
  let conflictsResolved = 0;

  for (const key of PERSONAL_STORAGE_KEYS) {
    const hasLoc = key in locKeys && locKeys[key] != null;
    const hasRem = key in remKeys && remKeys[key] != null;
    if (!hasLoc && !hasRem) continue;
    if (!hasLoc) {
      mergedKeys[key] = typeof remKeys[key] === "string" ? remKeys[key] : JSON.stringify(remKeys[key]);
      if (key === "gfr_wealth_lots_v1") addedLots += (safeParseJson(remKeys[key]) || []).length;
      if (key === "gfr_wealth_journal_v1") addedJournals += (safeParseJson(remKeys[key]) || []).length;
      continue;
    }
    if (!hasRem) {
      mergedKeys[key] = typeof locKeys[key] === "string" ? locKeys[key] : JSON.stringify(locKeys[key]);
      continue;
    }

    const locVal = safeParseJson(locKeys[key]);
    const remVal = safeParseJson(remKeys[key]);

    if (RECORD_ARRAY_KEYS.has(key) && Array.isArray(locVal) && Array.isArray(remVal)) {
      const map = new Map();
      for (const item of locVal) {
        map.set(recordKey(item, key), item);
      }
      for (const item of remVal) {
        const rk = recordKey(item, key);
        if (!map.has(rk)) {
          map.set(rk, item);
          if (key === "gfr_wealth_lots_v1") addedLots += 1;
          if (key === "gfr_wealth_journal_v1") addedJournals += 1;
        } else {
          const prev = map.get(rk);
          if (JSON.stringify(prev) !== JSON.stringify(item)) {
            conflictsResolved += 1;
            const prevT = recordTimestamp(prev);
            const nextT = recordTimestamp(item);
            if (nextT > prevT || (nextT === prevT && remTs >= locTs)) {
              map.set(rk, item);
            }
          }
        }
      }
      mergedKeys[key] = JSON.stringify(Array.from(map.values()));
    } else if (key === "gfr_v3_watchlist" && Array.isArray(locVal) && Array.isArray(remVal)) {
      const seen = new Set(locVal);
      const merged = [...locVal];
      for (const id of remVal) {
        if (!seen.has(id)) {
          seen.add(id);
          merged.push(id);
        }
      }
      mergedKeys[key] = JSON.stringify(merged);
    } else if (
      locVal &&
      remVal &&
      typeof locVal === "object" &&
      typeof remVal === "object" &&
      !Array.isArray(locVal) &&
      !Array.isArray(remVal)
    ) {
      // Field-level LWW object merge
      const mergedObj = remTs >= locTs ? { ...locVal, ...remVal } : { ...remVal, ...locVal };
      mergedKeys[key] = JSON.stringify(mergedObj);
    } else {
      mergedKeys[key] =
        remTs >= locTs
          ? typeof remKeys[key] === "string"
            ? remKeys[key]
            : JSON.stringify(remKeys[key])
          : typeof locKeys[key] === "string"
          ? locKeys[key]
          : JSON.stringify(locKeys[key]);
    }
  }

  return {
    payload: {
      schema: PERSONAL_SCHEMA,
      exported_at: new Date().toISOString(),
      key_count: Object.keys(mergedKeys).length,
      keys: mergedKeys,
    },
    stats: { addedLots, addedJournals, conflictsResolved, mergedKeyCount: Object.keys(mergedKeys).length },
  };
}

/**
 * Restore whitelisted personal localStorage keys from a decrypted payload.
 * mode: "replace" overwrites all whitelisted keys; "merge" writes present keys; "crdt" performs conflict-free record-level union.
 */
export function restoreLocalPersonalData(
  payload,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
  mode = "replace"
) {
  if (!payload || payload.schema !== PERSONAL_SCHEMA || !payload.keys || typeof payload.keys !== "object") {
    throw new Error("备份载荷格式不匹配（需要 gfr-personal-v1）");
  }
  if (!storage) {
    throw new Error("当前环境不可写入本地存储");
  }

  let effectivePayload = payload;
  let crdtStats = null;
  if (mode === "crdt") {
    const localNow = collectLocalPersonalData(storage);
    const merged = mergePersonalRecordsCrdt(localNow, payload);
    effectivePayload = merged.payload;
    crdtStats = merged.stats;
  }

  const restoredKeys = [];
  if (mode === "replace") {
    for (const k of PERSONAL_STORAGE_KEYS) {
      if (!(k in effectivePayload.keys)) {
        try { storage.removeItem(k); } catch (_) {}
      }
    }
  }
  for (const [k, v] of Object.entries(effectivePayload.keys)) {
    if (!PERSONAL_KEY_SET.has(k)) continue;
    const strVal = typeof v === "string" ? v : JSON.stringify(v);
    storage.setItem(k, strVal);
    restoredKeys.push(k);
  }
  return { restoredKeys, count: restoredKeys.length, mode, crdtStats };
}

/**
 * Optional Zero-Knowledge GitHub Gist ciphertext sync.
 * Strictly transfers ONLY encrypted gfr-vault-v1 ciphertext; PAT is used in-memory only.
 */
export async function syncVaultWithGist({ action, token, gistId = "", vaultObj = null, fetchImpl = globalThis.fetch }) {
  if (typeof fetchImpl !== "function") {
    throw new Error("当前环境不支持网络请求");
  }
  const cleanToken = String(token || "").trim();
  const cleanGistId = String(gistId || "").trim();
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (cleanToken) headers.Authorization = `Bearer ${cleanToken}`;

  if (action === "push") {
    if (!cleanToken) throw new Error("推送密文到私有 Gist 需要填写具备 gist 权限的临时 Token");
    if (!vaultObj || vaultObj.format !== VAULT_FORMAT || vaultObj.cipher !== "AES-256-GCM") {
      throw new Error("安全拦截：仅允许向 Gist 推送 AES-256-GCM 密文信封，禁止明文上传");
    }
    const body = {
      description: "Global Flow Radar Zero-Knowledge Encrypted Vault (AES-256-GCM)",
      public: false,
      files: {
        [VAULT_GIST_FILENAME]: {
          content: JSON.stringify(vaultObj, null, 2),
        },
      },
    };
    const isUpdate = Boolean(cleanGistId);
    const url = isUpdate
      ? `https://api.github.com/gists/${encodeURIComponent(cleanGistId)}`
      : "https://api.github.com/gists";
    const resp = await fetchImpl(url, {
      method: isUpdate ? "PATCH" : "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      throw new Error(`GitHub Gist 写入失败 (HTTP ${resp.status})，请检查 Token 权限与 Gist ID`);
    }
    const data = await resp.json();
    return {
      gistId: data.id,
      htmlUrl: data.html_url,
      updatedAt: data.updated_at,
    };
  }

  if (action === "pull") {
    if (!cleanGistId) throw new Error("拉取密文需要填写 Gist ID");
    const resp = await fetchImpl(`https://api.github.com/gists/${encodeURIComponent(cleanGistId)}`, {
      method: "GET",
      headers,
    });
    if (!resp.ok) {
      throw new Error(`GitHub Gist 读取失败 (HTTP ${resp.status})，私有 Gist 需填写 Token`);
    }
    const data = await resp.json();
    const file = data?.files?.[VAULT_GIST_FILENAME] || Object.values(data?.files || {})[0];
    if (!file || typeof file.content !== "string") {
      throw new Error("目标 Gist 中未找到加密保险箱文件");
    }
    const parsed = JSON.parse(file.content);
    if (parsed?.format !== VAULT_FORMAT) {
      throw new Error("Gist 文件内容不是有效的 gfr-vault-v1 密文");
    }
    return {
      gistId: data.id,
      updatedAt: data.updated_at,
      vaultObj: parsed,
    };
  }

  throw new Error("未知同步操作");
}
