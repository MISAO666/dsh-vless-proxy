// Same-origin settings API for the VLESS proxy page.
// Security: Host allowlist (DNS rebinding), required custom header (CSRF),
// Origin/Host match, bounded bodies, no-store responses, and no secret echo.
import { normalizeMirror, normalizeProbeUrl } from "./config.js";
import { parseNodeList, summarizeNodes } from "./uri.js";

export const PROXY_HEADER = "x-dsh-vless-proxy";
export const SETTINGS_ROUTE = "/_dsh/vless-proxy";
export const TRAFFIC_ROUTE = "/_dsh/vless-proxy/traffic";
const DEFAULT_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "::1"];
const MAX_POST_BODY = 256 * 1024;

export function hostFromHeader(hostHeader) {
  if (!hostHeader) return "";
  let value = String(hostHeader).trim().toLowerCase();
  if (value.startsWith("[")) {
    const close = value.indexOf("]");
    return close === -1 ? value : value.slice(1, close);
  }
  const colon = value.lastIndexOf(":");
  if (colon !== -1 && value.indexOf(":") === colon && /^\d+$/.test(value.slice(colon + 1))) value = value.slice(0, colon);
  return value;
}

export function isAllowedHost(hostHeader, allowed) {
  const host = hostFromHeader(hostHeader);
  if (!host) return true;
  const list = Array.isArray(allowed) && allowed.length ? allowed : DEFAULT_ALLOWED_HOSTS;
  return list.map((item) => String(item).trim().toLowerCase()).includes(host);
}

export function originMatchesHost(origin, hostHeader) {
  try {
    const parsed = new URL(String(origin));
    const expected = String(hostHeader || "").trim().toLowerCase();
    if (!expected) return true;
    return parsed.host.toLowerCase() === expected;
  } catch {
    return false;
  }
}

export function publicState(cfg, engineStatus) {
  let nodes = [];
  try {
    const parsed = parseNodeList(cfg.nodes.join("\n"));
    nodes = summarizeNodes(parsed.nodes);
  } catch {}
  return {
    ok: true,
    value: {
      configVersion: cfg.configVersion,
      enabled: Boolean(cfg.enabled),
      selectedNode: cfg.selectedNode,
      bypassHosts: [...cfg.bypassHosts],
      probeUrl: cfg.probeUrl,
      downloadMirror: cfg.downloadMirror,
    },
    nodes,
    engine: engineStatus,
  };
}

function send(res, code, body) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_POST_BODY) {
      const error = new Error("payload too large");
      error.code = "TOO_LARGE";
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function errorMessage(error) {
  return String((error && error.message) || error);
}

/**
 * @param {object} opts
 * @param {() => object} opts.getConfig current normalized config
 * @param {(payload: object) => Promise<object>} opts.save persist + reconcile
 * @param {(request: object) => Promise<object>} opts.test probe a node
 * @param {() => object} opts.status current engine snapshot
 * @param {string[]} [opts.allowedHosts]
 */
export function createSettingsHandler(opts) {
  return async function handler(req, res) {
    const headers = req.headers || {};
    if (!isAllowedHost(headers.host, opts.allowedHosts)) return send(res, 403, { ok: false, error: "forbidden host" });
    if (req.method === "GET") {
      return send(res, 200, publicState(opts.getConfig(), opts.status()));
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return send(res, 405, { ok: false, error: "method not allowed" });
    }
    if (String(headers[PROXY_HEADER] || "") !== "1") return send(res, 403, { ok: false, error: `missing ${PROXY_HEADER} header` });
    if (headers.origin && !originMatchesHost(headers.origin, headers.host)) return send(res, 403, { ok: false, error: "cross-origin request" });

    let raw;
    try {
      raw = await readBody(req);
    } catch (error) {
      return send(res, error.code === "TOO_LARGE" ? 413 : 400, { ok: false, error: errorMessage(error) });
    }
    let payload;
    try {
      payload = JSON.parse(raw || "{}");
    } catch {
      return send(res, 400, { ok: false, error: "invalid JSON body" });
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return send(res, 400, { ok: false, error: "JSON body must be an object" });

    if (payload.action === "test") {
      try {
        const current = opts.getConfig();
        let nodes;
        if (typeof payload.nodesText === "string" && payload.nodesText.trim() !== "") {
          const parsed = parseNodeList(payload.nodesText);
          if (parsed.errors.length > 0) {
            return send(res, 400, { ok: false, error: `line ${parsed.errors[0].line}: ${parsed.errors[0].error}`, nodeErrors: parsed.errors });
          }
          nodes = parsed.nodes;
        } else {
          nodes = parseNodeList(current.nodes.join("\n")).nodes;
        }
        if (nodes.length === 0) return send(res, 400, { ok: false, error: "Add a VLESS node before testing" });
        let selected = payload.selectedNode !== undefined ? Number(payload.selectedNode) : Number(current.selectedNode);
        if (!Number.isInteger(selected) || selected < 0 || selected >= nodes.length) selected = 0;
        const probeUrl = normalizeProbeUrl(payload.probeUrl !== undefined ? payload.probeUrl : current.probeUrl);
        const mirror = normalizeMirror(payload.downloadMirror !== undefined ? payload.downloadMirror : current.downloadMirror);
        const result = await opts.test({ node: nodes[selected], probeUrl, mirror });
        return send(res, 200, { ok: true, result });
      } catch (error) {
        return send(res, 400, { ok: false, error: errorMessage(error) });
      }
    }

    if (payload.action === "save") {
      try {
        const state = await opts.save(payload);
        return send(res, 200, state);
      } catch (error) {
        return send(res, 400, { ok: false, error: errorMessage(error), ...(error.nodeErrors ? { nodeErrors: error.nodeErrors } : {}) });
      }
    }

    if (payload.action === "deleteNode") {
      try {
        if (typeof opts.removeNode !== "function") throw new Error("node deletion is unavailable");
        const state = await opts.removeNode(payload.index);
        return send(res, 200, state);
      } catch (error) {
        return send(res, 400, { ok: false, error: errorMessage(error) });
      }
    }
    return send(res, 400, { ok: false, error: "unknown action" });
  };
}

/**
 * Same-origin read/clear API for the seven-day traffic ledger.
 * @param {{ traffic: import('./traffic-store.js').TrafficStore, allowedHosts?: string[] }} opts
 */
export function createTrafficHandler({ traffic, allowedHosts }) {
  return async function handler(req, res) {
    const headers = req.headers || {};
    if (!isAllowedHost(headers.host, allowedHosts)) return send(res, 403, { ok: false, error: "forbidden host" });
    if (req.method === "GET") {
      let days = 7;
      let limit = 300;
      try {
        const params = new URL(req.url || "/", "http://localhost").searchParams;
        if (params.has("days")) days = Number(params.get("days"));
        if (params.has("limit")) limit = Number(params.get("limit"));
      } catch {}
      return send(res, 200, { ok: true, ...traffic.query({ days, limit }) });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return send(res, 405, { ok: false, error: "method not allowed" });
    }
    if (String(headers[PROXY_HEADER] || "") !== "1") return send(res, 403, { ok: false, error: `missing ${PROXY_HEADER} header` });
    if (headers.origin && !originMatchesHost(headers.origin, headers.host)) return send(res, 403, { ok: false, error: "cross-origin request" });
    let raw;
    try {
      raw = await readBody(req);
    } catch (error) {
      return send(res, error.code === "TOO_LARGE" ? 413 : 400, { ok: false, error: errorMessage(error) });
    }
    let payload;
    try {
      payload = JSON.parse(raw || "{}");
    } catch {
      return send(res, 400, { ok: false, error: "invalid JSON body" });
    }
    if (payload && payload.action === "clearTraffic") {
      await traffic.clear();
      return send(res, 200, { ok: true, cleared: true, ...traffic.query({ days: 7, limit: 300 }) });
    }
    return send(res, 400, { ok: false, error: "unknown action" });
  };
}
