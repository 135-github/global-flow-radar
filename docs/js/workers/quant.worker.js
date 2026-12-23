/**
 * Global Flow Radar V10.5 — Web Worker Parallel Quant Engine
 * Offloads empirical covariance Risk Parity, 5-window Crisis Replay, and 1,200-path
 * Block-Bootstrap Monte Carlo simulation off the main UI thread for silky 60fps interaction.
 */

import {
  computeRiskAttribution,
  runBlockBootstrapMC,
  runCrisisReplay,
} from "../quantLab.js";
import {
  runSensitivityGrid,
  runStrategyBacktest,
  runWalkForwardValidation,
} from "../strategyLab.js";
import { runLifecycleSimulation } from "../lifePlanner.js";

export function executeQuantJob(task, payload) {
  if (task === "risk_crisis_mc") {
    const {
      seriesMap,
      holdings,
      windowDays,
      benchmarkId = "510300",
      horizonYears = 3,
      initialCapital = 100000,
      monthlyContribution = 5000,
      simulations = 1200,
      blockSize = 10,
      seed = 20261221,
    } = payload || {};

    const risk = computeRiskAttribution(seriesMap, holdings, windowDays);
    const episodes = runCrisisReplay(seriesMap, holdings, benchmarkId);
    const mc = runBlockBootstrapMC({
      seriesMap,
      holdings,
      horizonYears,
      initialCapital,
      monthlyContribution,
      simulations,
      blockSize,
      seed,
    });
    return { risk, episodes, mc, engine: "worker", simulations };
  }
  if (task === "strategy_lab") {
    const {
      bars,
      divs = [],
      fxBars = null,
      currency = "CNY",
      config = {},
    } = payload || {};
    const backtest = runStrategyBacktest(bars, config, { divs, fxBars, currency });
    const plateau = runSensitivityGrid(bars, config, { divs });
    const walkForward = runWalkForwardValidation(bars, config, { divs });
    return { backtest, plateau, walkForward, engine: "worker" };
  }
  if (task === "life_swr") {
    const res = runLifecycleSimulation(payload || {});
    return { ...res, engine: "worker" };
  }
  throw new Error(`Unknown quant worker task: ${task}`);
}

if (typeof self !== "undefined" && typeof self.postMessage === "function" && typeof document === "undefined") {
  self.onmessage = (event) => {
    const { reqId, task, payload } = event?.data || {};
    try {
      const result = executeQuantJob(task, payload);
      self.postMessage({ reqId, ok: true, result });
    } catch (err) {
      self.postMessage({ reqId, ok: false, error: err?.message || "Quant worker error" });
    }
  };
}
