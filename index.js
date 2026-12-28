// dsh-vless-proxy — Host half of the DSH VLESS API proxy bundle.
//
// The plugin wraps the Host process's global fetch, routing public HTTP(S) API
// requests through a loopback HTTP inbound owned by a managed Xray-core child.
// Only the selected VLESS node leaves the machine. Disabling or unloading the
// plugin restores direct fetch and terminates the child process.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { configPath, loadConfig, writeConfig, applySettingsPatch, removeNodeAt, runtimeRoot } from "./lib/config.js";
import { createEngine } from "./lib/engine.js";
import { createFetchWrapper, extractRequestUrl, VlessProxyError } from "./lib/proxy-fetch.js";
import { shouldBypassHost } from "./lib/bypass.js";
import { createSettingsHandler, createTrafficHandler, SETTINGS_ROUTE, TRAFFIC_ROUTE, publicState } from "./lib/routes.js";
import { TrafficStore } from "./lib/traffic-store.js";

export const name = "vless-proxy";
export const inject = [];

function localHostAllowlist() {
  const names = new Set(["127.0.0.1", "localhost", "::1"]);
  try { if (os.hostname()) names.add(os.hostname().toLowerCase()); } catch {}
  try {
    for (const list of Object.values(os.networkInterfaces() || {})) {
      for (const item of list || []) if (item && typeof item.address === "string") names.add(item.address.toLowerCase());
    }
  } catch {}
  return [...names].filter(Boolean);
}

export function apply(ctx) {
  const file = configPath();
  const logger = ctx && ctx.logger && typeof ctx.logger.error === "function" ? ctx.logger : console;
  const info = typeof logger.info === "function" ? logger.info.bind(logger) : logger.error.bind(logger);
  const error = typeof logger.error === "function" ? logger.error.bind(logger) : console.error.bind(console);
  const report = (message) => info(`[vless-proxy] ${message}`);

  let cfg = loadConfig(file);
  let disposed = false;
  let wrapped = false;
  const originalFetch = globalThis.fetch;
  const engine = createEngine({ report });
  const traffic = new TrafficStore({ dir: path.join(runtimeRoot(), "traffic"), report });
  let applyPromise = Promise.resolve();
  let applying = false;

  function scheduleApply() {
    applying = true;
    const next = engine.apply(cfg).catch((err) => {
      error("[vless-proxy] engine reconciliation failed:", (err && err.message) || err);
      return engine.status();
    });
    applyPromise = next.finally(() => { applying = false; });
    return applyPromise;
  }

  function resolveRoute(input) {
    if (disposed || !cfg.enabled) return null;
    let url;
    try {
      url = new URL(extractRequestUrl(input));
    } catch {
      return null; // Let the original fetch produce its usual invalid-URL error.
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (shouldBypassHost(url.hostname, cfg.bypassHosts)) return null;

    const status = engine.status();
    if (status.phase === "running") {
      const agent = engine.getAgent();
      if (agent) return { agent, nodeLabel: status.node ? status.node.remark : "" };
    }
    if (applying || status.phase === "starting" || status.phase === "off") {
      return { wait: applyPromise, getAgent: () => engine.getAgent() };
    }
    const detail = status.error || status.message || "engine is not running";
    return {
      error: new VlessProxyError(`VLESS proxy is enabled but unavailable: ${detail}. Disable it in Settings → VLESS API proxy to restore direct access.`),
      getAgent: () => null,
    };
  }

  const wrapper = createFetchWrapper({ originalFetch: (input, init) => originalFetch(input, init), resolveRoute, traffic });
  if (typeof originalFetch === "function") {
    globalThis.fetch = wrapper;
    wrapped = true;
  } else {
    error("[vless-proxy] globalThis.fetch is unavailable; API requests cannot be proxied");
  }

  async function save(payload) {
    const next = applySettingsPatch(cfg, payload);
    cfg = writeConfig(next, file);
    info(`[vless-proxy] settings saved: enabled=${cfg.enabled}, nodes=${cfg.nodes.length}, selected=${cfg.selectedNode}`);
    await scheduleApply();
    return publicState(cfg, engine.status());
  }

  async function removeNode(index) {
    const removed = Number(index);
    const next = removeNodeAt(cfg, removed);
    cfg = writeConfig(next, file);
    info(`[vless-proxy] removed node #${removed}; remaining=${cfg.nodes.length}, selected=${cfg.selectedNode}, enabled=${cfg.enabled}`);
    await scheduleApply();
    return publicState(cfg, engine.status());
  }

  const handler = createSettingsHandler({
    allowedHosts: localHostAllowlist(),
    getConfig: () => cfg,
    status: () => engine.status(),
    save,
    test: ({ node, probeUrl, mirror }) => engine.probe({ node, probeUrl, mirror }),
    removeNode,
  });
  const trafficHandler = createTrafficHandler({ traffic, allowedHosts: localHostAllowlist() });

  ctx.inject(["webServer"], function (webCtx) {
    webCtx.effect(function () {
      const disposeSettings = webCtx.webServer.register({
        kind: "exact",
        path: SETTINGS_ROUTE,
        // Local-only API with its own Host/Origin/custom-header guards, matching
        // the pattern used by other DSH settings plugins.
        auth: "anonymous",
        handler,
      });
      const disposeTraffic = webCtx.webServer.register({
        kind: "exact",
        path: TRAFFIC_ROUTE,
        auth: "anonymous",
        handler: trafficHandler,
      });
      info(`[vless-proxy] settings routes ${SETTINGS_ROUTE}, ${TRAFFIC_ROUTE}`);
      return () => {
        try { disposeTraffic && disposeTraffic(); } catch {}
        try { disposeSettings && disposeSettings(); } catch {}
      };
    }, "vless-proxy: web settings and traffic routes");
  });

  // External edits to vless-proxy.json are hot-reloaded. Directory watch is used
  // because atomic replacement changes the watched file's identity.
  const watchers = [];
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let debounce = null;
    const w = fs.watch(path.dirname(file), (_event, changed) => {
      if (disposed || (changed && String(changed) !== path.basename(file))) return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = null;
        try {
          const next = loadConfig(file);
          if (JSON.stringify(next) === JSON.stringify(cfg)) return;
          cfg = next;
          info(`[vless-proxy] config file changed: enabled=${cfg.enabled}, nodes=${cfg.nodes.length}, selected=${cfg.selectedNode}`);
          scheduleApply();
        } catch (err) {
          error("[vless-proxy] hot reload failed:", (err && err.message) || err);
        }
      }, 120);
      debounce.unref?.();
    });
    w.on("error", () => {});
    w.unref?.();
    watchers.push(w);
  } catch (err) {
    error("[vless-proxy] cannot watch config file:", (err && err.message) || err);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    for (const watcher of watchers) {
      try { watcher.close(); } catch {}
    }
    watchers.length = 0;
    if (wrapped) {
      if (globalThis.fetch === wrapper) globalThis.fetch = originalFetch;
      else error("[vless-proxy] another wrapper is layered over this plugin; its calls now pass through to direct fetch");
      wrapped = false;
    }
    return Promise.resolve()
      .then(() => traffic.dispose())
      .catch(() => {})
      .then(() => engine.dispose())
      .catch(() => {})
      .finally(() => info("[vless-proxy] stopped"));
  }

  // Own the fetch wrapper, watcher, and child process through the Cordis effect
  // so profile recomposition and HMR unload run the same cleanup as shutdown.
  // (This effect is also what terminates the Xray child on row disable.)
  ctx.effect(() => cleanup, "vless-proxy: lifecycle");

  info(`[vless-proxy] ready (enabled=${cfg.enabled}, nodes=${cfg.nodes.length}, config=${file})`);
  scheduleApply();
}
