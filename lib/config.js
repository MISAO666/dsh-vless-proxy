// Persistent settings for dsh-vless-proxy. Kept beside other DSH data, never
// inside the composed profile patch. Node URIs contain credentials, so the file
// is written atomically with owner-only permissions where the OS supports it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { nodeIdentity, parseNodeList, parseVlessUri } from "./uri.js";

export const DEFAULT_MIRROR = "https://gh-proxy.com/";
export const DEFAULT_PROBE_URL = "https://www.cloudflare.com/cdn-cgi/trace";
// v0.1.0/v0.1.1 shipped Baidu as the default. Many proxy exits intentionally
// reset Chinese destinations, so migrate that legacy default to Cloudflare.
export const LEGACY_PROBE_URL = "https://www.baidu.com/";
export const CONFIG_VERSION = 2;
export const DEFAULT_BYPASS = ["localhost", "127.0.0.1", "::1", "[::1]", ".local"];

export function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
}

export function configPath() {
  return path.join(dshHome(), "vless-proxy.json");
}

export function runtimeRoot() {
  return path.join(dshHome(), "vless-proxy");
}

export function defaults() {
  return {
    configVersion: CONFIG_VERSION,
    enabled: false,
    selectedNode: 0,
    nodes: [],
    bypassHosts: [...DEFAULT_BYPASS],
    probeUrl: DEFAULT_PROBE_URL,
    downloadMirror: DEFAULT_MIRROR,
  };
}

export function normalizeMirror(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return DEFAULT_MIRROR;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("download mirror must be an http(s) URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("download mirror must be an http(s) URL");
  }
  if (url.search || url.hash) throw new Error("download mirror must be a plain URL prefix without query or fragment");
  return url.href.endsWith("/") ? url.href : `${url.href}/`;
}

export function normalizeProbeUrl(value) {
  const raw = String(value ?? "").trim() || DEFAULT_PROBE_URL;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("probe URL must be an http(s) URL");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("probe URL must be an http(s) URL");
  }
  return url.href;
}

export function normalizeBypass(value) {
  const input = Array.isArray(value) ? value : String(value ?? "").split(/[\s,;]+/);
  const out = [];
  const seen = new Set();
  for (const item of input) {
    let rule = String(item ?? "").trim().toLowerCase();
    if (!rule) continue;
    if (rule.startsWith("*.")) rule = rule.slice(1);
    if (rule.includes("://") || /[/\\?#@]/.test(rule)) {
      throw new Error(`invalid bypass rule "${String(item).trim()}" (use hostnames, domain suffixes, or IP addresses)`);
    }
    if (!seen.has(rule)) {
      seen.add(rule);
      out.push(rule);
    }
  }
  return out;
}

/**
 * Validate and normalize a candidate config. Throws on invalid values.
 * @param {object} value
 */
export function toConfig(value) {
  const merged = { ...defaults(), ...(value && typeof value === "object" ? value : {}) };
  const nodes = [];
  if (!Array.isArray(merged.nodes)) throw new Error("nodes must be an array of VLESS URIs");
  for (let i = 0; i < merged.nodes.length; i++) {
    try {
      nodes.push(parseVlessUri(merged.nodes[i]).raw);
    } catch (error) {
      throw new Error(`node ${i + 1}: ${String((error && error.message) || error)}`);
    }
  }
  let selectedNode = Number(merged.selectedNode);
  if (!Number.isInteger(selectedNode) || selectedNode < 0) selectedNode = 0;
  if (nodes.length > 0 && selectedNode >= nodes.length) selectedNode = 0;
  if (nodes.length === 0) selectedNode = 0;
  const enabled = Boolean(merged.enabled);
  if (enabled && nodes.length === 0) throw new Error("add at least one valid VLESS node before enabling the proxy");
  return {
    configVersion: CONFIG_VERSION,
    enabled,
    selectedNode,
    nodes,
    bypassHosts: normalizeBypass(merged.bypassHosts),
    probeUrl: normalizeProbeUrl(merged.probeUrl),
    downloadMirror: normalizeMirror(merged.downloadMirror),
  };
}

export function loadConfig(file = configPath()) {
  try {
    if (!fs.existsSync(file)) return defaults();
    let raw = fs.readFileSync(file, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults();
    // Manual edits may contain a bad line. Keep the rest loadable; enabling an
    // empty result still fails closed in the engine rather than leaking direct.
    const nodes = [];
    if (Array.isArray(parsed.nodes)) {
      for (const item of parsed.nodes) {
        try { nodes.push(parseVlessUri(item).raw); } catch {}
      }
    }
    const migrated = { ...parsed };
    if (!parsed.configVersion && parsed.probeUrl === LEGACY_PROBE_URL) migrated.probeUrl = DEFAULT_PROBE_URL;
    const candidate = { ...defaults(), ...migrated, nodes };
    if (candidate.enabled && nodes.length === 0) candidate.enabled = true;
    try {
      return toConfig(candidate);
    } catch (error) {
      console.error(`[vless-proxy] invalid config ${file}: ${(error && error.message) || error}`);
      return { ...defaults(), enabled: Boolean(parsed.enabled), nodes };
    }
  } catch (error) {
    console.error(`[vless-proxy] cannot read config ${file}: ${(error && error.message) || error}`);
    return defaults();
  }
}

export function writeConfig(config, file = configPath()) {
  const normalized = toConfig(config);
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(normalized, null, 2), { encoding: "utf8", mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch {}
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, 0o600); } catch {}
  return normalized;
}

/**
 * Incrementally append nodes from textarea input. Existing nodes are never
 * replaced here; duplicates (same credentials/transport) are ignored. Deletion
 * is a separate node-management operation.
 */
export function withNodeText(current, text) {
  if (typeof text !== "string" || text.trim() === "") return current;
  const parsed = parseNodeList(text);
  if (parsed.errors.length > 0) {
    const first = parsed.errors[0];
    const error = new Error(`line ${first.line}: ${first.error}`);
    error.nodeErrors = parsed.errors;
    throw error;
  }
  if (parsed.nodes.length === 0) {
    const error = new Error("no VLESS URI found in the submitted text");
    error.nodeErrors = [];
    throw error;
  }
  const existing = current.nodes.map((raw) => parseVlessUri(raw));
  const seen = new Set(existing.map(nodeIdentity));
  const additions = [];
  for (const node of parsed.nodes) {
    const id = nodeIdentity(node);
    if (seen.has(id)) continue;
    seen.add(id);
    additions.push(node.raw);
  }
  return {
    ...current,
    nodes: [...current.nodes, ...additions],
    selectedNode: current.nodes.length > 0 ? Math.min(Number(current.selectedNode) || 0, current.nodes.length + additions.length - 1) : 0,
  };
}

/** Remove one saved node by index, keeping the active selection valid. */
export function removeNodeAt(current, index) {
  const at = Number(index);
  if (!Number.isInteger(at) || at < 0 || at >= current.nodes.length) throw new Error("node index is out of range");
  const nodes = [...current.nodes];
  nodes.splice(at, 1);
  let selectedNode = Number(current.selectedNode) || 0;
  let enabled = Boolean(current.enabled);
  if (nodes.length === 0) {
    selectedNode = 0;
    enabled = false; // Removing the last node also stops the proxy cleanly.
  } else {
    if (at < selectedNode) selectedNode -= 1;
    else if (at === selectedNode) selectedNode = Math.min(at, nodes.length - 1);
  }
  return toConfig({ ...current, nodes, selectedNode, enabled });
}

/** Apply a settings-page save request to the current config. */
export function applySettingsPatch(current, payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  let next = { ...current };
  if (typeof body.nodesText === "string" && body.nodesText.trim() !== "") {
    next = withNodeText(next, body.nodesText);
  }
  if (body.clearNodes === true) next.nodes = [];
  if (body.enabled !== undefined) next.enabled = Boolean(body.enabled);
  if (body.selectedNode !== undefined) next.selectedNode = Number(body.selectedNode);
  if (body.bypassHosts !== undefined) next.bypassHosts = body.bypassHosts;
  if (body.probeUrl !== undefined) next.probeUrl = body.probeUrl;
  if (body.downloadMirror !== undefined) next.downloadMirror = body.downloadMirror;
  return toConfig(next);
}
