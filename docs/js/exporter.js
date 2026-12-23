/**
 * Global Flow Radar v4 — Zero-CDN CSV & PNG Export Utilities (Phase 4 H4)
 */

import { getCssVar } from "./format.js";

function csvCell(val) {
  if (val === null || val === undefined) return "";
  let s = String(val);
  // Prevent CSV formula injection in spreadsheet software while preserving signed numbers
  if (/^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^[+-]?\d+(\.\d+)?%?$/.test(s.trim()))) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function rowsToCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows || []) {
    lines.push((row || []).map(csvCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 150);
}

export function exportCsv(filename, headers, rows) {
  const csv = rowsToCsv(headers, rows);
  downloadBlob(filename, new Blob([csv], { type: "text/csv;charset=utf-8" }));
}

export function exportJson(filename, obj) {
  const txt = JSON.stringify(obj, null, 2);
  downloadBlob(filename, new Blob([txt], { type: "application/json;charset=utf-8" }));
}

function resolveCssVarsInString(str) {
  return String(str).replace(/var\((--[a-zA-Z0-9_-]+)(?:,\s*([^)]+))?\)/g, (_m, name, fb) => {
    const v = getCssVar(name);
    return v || (fb ? fb.trim() : "#848E9C");
  });
}

export async function exportSvgToPng(svgEl, filename, { scale = 2, bgColor = null, padding = 16, title = "", underCanvas = null } = {}) {
  if (!svgEl) return false;
  const vbAttr = svgEl.getAttribute("viewBox");
  let w = Number(svgEl.getAttribute("width")) || 820;
  let h = Number(svgEl.getAttribute("height")) || 400;
  if (vbAttr) {
    const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      w = parts[2];
      h = parts[3];
    }
  }

  const clone = svgEl.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(w));
  clone.setAttribute("height", String(h));
  if (!clone.style.fontFamily) {
    clone.style.fontFamily = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  }

  const rawXml = new XMLSerializer().serializeToString(clone);
  const resolvedXml = resolveCssVarsInString(rawXml);
  const svgBlob = new Blob([resolvedXml], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = svgUrl;
    });
    const headerH = title ? 26 : 0;
    const footerH = 18;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((w + padding * 2) * scale);
    canvas.height = Math.round((h + padding * 2 + headerH + footerH) * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.scale(scale, scale);

    const fillBg = bgColor || getCssVar("--panel") || "#161A1E";
    const textCol = getCssVar("--text") || "#EAECEF";
    const mutedCol = getCssVar("--text-sec") || "#848E9C";
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, w + padding * 2, h + padding * 2 + headerH + footerH);

    if (title) {
      ctx.fillStyle = textCol;
      ctx.font = '700 13px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(title, padding, padding + 14);
    }

    if (underCanvas && underCanvas.width > 0 && underCanvas.height > 0) {
      ctx.drawImage(underCanvas, padding, padding + headerH, w, h);
    }
    ctx.drawImage(img, padding, padding + headerH, w, h);

    ctx.fillStyle = mutedCol;
    ctx.font = '10px system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
    const stamp = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
    ctx.fillText(`Global Flow Radar · 仅供学习研究，不构成投资建议 · ${stamp}`, padding, padding + headerH + h + 13);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (pngBlob) {
      downloadBlob(filename, pngBlob);
      return true;
    }
    return false;
  } catch (_) {
    return false;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function exportContainerSvgToPng(container, filename, opts = {}) {
  const svg = container?.querySelector("svg");
  const underCanvas = container?.querySelector("canvas.chart-hybrid-canvas");
  return exportSvgToPng(svg, filename, { ...opts, underCanvas });
}
