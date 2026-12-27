export function validatePriceAlert(rule, catalog, alerts) {
  const symbol = String(rule?.symbol ?? "").trim().toUpperCase();
  const value = Number(rule?.value);
  const op = rule?.op;
  if (!catalog.has(symbol)) return {error:"找不到该标的，请核对代码。"};
  if (!Number.isFinite(value) || value <= 0) return {error:"目标价格要大于 0。"};
  if (![">=", "<="].includes(op)) return {error:"请选择提醒方向。"};
  if (alerts.some(a => !a?.triggered && a?.symbol===symbol && a.op===op && Number(a.value)===value)) {
    return {error:"相同的提醒已在监控中。"};
  }
  return {rule:{symbol,op,value,triggered:false}};
}
