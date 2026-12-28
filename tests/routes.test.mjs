import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createSettingsHandler, createTrafficHandler, PROXY_HEADER } from "../lib/routes.js";
import { toConfig, defaults } from "../lib/config.js";

const UUID = "11111111-1111-4111-8111-111111111111";
const NODE = `vless://${UUID}@node.example.com:443?security=tls&type=tcp#Demo`;
const HOST = "127.0.0.1:57297";

async function call(handler, { method = "GET", headers = {}, body, url = "/_dsh/vless-proxy" } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body)]);
  req.method = method;
  req.headers = { host: HOST, ...headers };
  req.url = url;
  const chunks = [];
  let status = 0;
  let responseHeaders = {};
  const res = {
    writeHead(code, values) { status = code; responseHeaders = values || {}; },
    setHeader(name, value) { responseHeaders[name] = value; },
    end(data) { if (data) chunks.push(Buffer.from(data)); },
  };
  await handler(req, res);
  const text = Buffer.concat(chunks).toString("utf8");
  return { status, headers: responseHeaders, text, json: text ? JSON.parse(text) : null };
}

function setup(overrides = {}) {
  let cfg = toConfig({ ...defaults(), nodes: [NODE] });
  const calls = { save: [], test: [], removeNode: [] };
  const engine = { phase: "off", message: "Proxy is off", error: null, node: null, logs: [], core: { phase: "missing", version: "v26.12.22" } };
  const handler = createSettingsHandler({
    allowedHosts: ["127.0.0.1", "localhost"],
    getConfig: () => cfg,
    status: () => engine,
    save: async (payload) => { calls.save.push(payload); cfg = { ...cfg, enabled: payload.enabled === true }; return { ok: true, value: cfg, nodes: [], engine }; },
    test: async (request) => { calls.test.push(request); return { ok: true, status: 204, latencyMs: 42 }; },
    removeNode: async (index) => { calls.removeNode.push(index); return { ok: true, value: cfg, nodes: [], engine }; },
    ...overrides,
  });
  return { handler, calls, getCfg: () => cfg };
}

test("GET returns settings and node summaries without credentials", async () => {
  const { handler } = setup();
  const res = await call(handler);
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.value.enabled, false);
  assert.equal(res.json.value.downloadMirror, "https://gh-proxy.com/");
  assert.equal(res.json.nodes.length, 1);
  assert.equal(res.json.nodes[0].remark, "Demo");
  assert.equal(res.json.nodes[0].endpoint, "node.example.com:443");
  assert.equal(res.text.includes(UUID), false);
  assert.equal(res.text.includes("vless://"), false);
  assert.equal(res.headers["Cache-Control"], "no-store");
});

test("Host, custom-header, and Origin guards reject cross-site writes", async () => {
  const { handler, calls } = setup();
  const body = JSON.stringify({ action: "save", enabled: true });
  assert.equal((await call(handler, { method: "POST", headers: { host: "evil.example", [PROXY_HEADER]: "1" }, body })).status, 403);
  assert.equal((await call(handler, { method: "POST", body })).status, 403);
  assert.equal((await call(handler, { method: "POST", headers: { [PROXY_HEADER]: "1", origin: "https://evil.example" }, body })).status, 403);
  assert.equal(calls.save.length, 0);
});

test("save forwards validated payload and returns public state", async () => {
  const { handler, calls } = setup();
  const res = await call(handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1", origin: `http://${HOST}` },
    body: JSON.stringify({ action: "save", enabled: true }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.value.enabled, true);
  assert.equal(calls.save.length, 1);
});

test("deleteNode is a separate node-management action", async () => {
  const { handler, calls } = setup();
  const res = await call(handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1" },
    body: JSON.stringify({ action: "deleteNode", index: 2 }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.deepEqual(calls.removeNode, [2]);
  assert.equal(calls.save.length, 0);
  const missing = setup({ removeNode: async () => { throw new Error("node index is out of range"); } });
  const bad = await call(missing.handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1" },
    body: JSON.stringify({ action: "deleteNode", index: 99 }),
  });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /out of range/);
});

test("save and test surface validation errors as 400", async () => {
  const { handler } = setup({ save: async () => { const error = new Error("line 2: bad URI"); error.nodeErrors = [{ line: 2, error: "bad URI" }]; throw error; } });
  const res = await call(handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1" },
    body: JSON.stringify({ action: "save", enabled: true, nodesText: `${NODE}\nbad` }),
  });
  assert.equal(res.status, 400);
  assert.equal(res.json.nodeErrors[0].line, 2);
  const testRes = await call(handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1" },
    body: JSON.stringify({ action: "test", nodesText: "broken" }),
  });
  assert.equal(testRes.status, 400);
  assert.match(testRes.json.error, /line 1/);
});

test("test action uses draft text and returns probe result without saving", async () => {
  const { handler, calls } = setup();
  const draft = `vless://${UUID}@draft.example.com:8443?security=tls&type=ws&path=%2Fws#Draft`;
  const res = await call(handler, {
    method: "POST",
    headers: { [PROXY_HEADER]: "1" },
    body: JSON.stringify({ action: "test", nodesText: draft, selectedNode: 0, probeUrl: "https://example.com/trace" }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.result.ok, true);
  assert.equal(res.json.result.latencyMs, 42);
  assert.equal(calls.test.length, 1);
  assert.equal(calls.test[0].node.address, "draft.example.com");
  assert.equal(calls.test[0].probeUrl, "https://example.com/trace");
  assert.equal(calls.save.length, 0);
  assert.equal(res.text.includes(UUID), false);
});

test("rejects malformed JSON, oversized bodies, and unsupported methods", async () => {
  const { handler } = setup();
  const headers = { [PROXY_HEADER]: "1" };
  assert.equal((await call(handler, { method: "POST", headers, body: "{" })).status, 400);
  assert.equal((await call(handler, { method: "POST", headers, body: JSON.stringify({ action: "nope" }) })).status, 400);
  assert.equal((await call(handler, { method: "DELETE" })).status, 405);
  const huge = JSON.stringify({ action: "save", nodesText: "x".repeat(300 * 1024) });
  assert.equal((await call(handler, { method: "POST", headers, body: huge })).status, 413);
});

test("traffic API reads seven-day aggregates and clears only with CSRF guards", async () => {
  const calls = { query: [], clear: 0 };
  const traffic = {
    query(options) {
      calls.query.push(options);
      return { generatedAt: 123, windowDays: options.days, summary: { requests: 2, success: 2, errors: 0, successRate: 1, uploadBytes: 5, downloadBytes: 9, totalBytes: 14 }, daily: [], hosts: [], entries: [], totalEntries: 2, truncated: false, limit: options.limit };
    },
    async clear() { calls.clear += 1; },
  };
  const handler = createTrafficHandler({ traffic, allowedHosts: ["127.0.0.1", "localhost"] });
  const got = await call(handler, { url: "/_dsh/vless-proxy/traffic?days=7&limit=50" });
  assert.equal(got.status, 200);
  assert.equal(got.json.ok, true);
  assert.equal(got.json.summary.totalBytes, 14);
  assert.deepEqual(calls.query[0], { days: 7, limit: 50 });
  assert.equal(got.headers["Cache-Control"], "no-store");
  const blocked = await call(handler, { method: "POST", url: "/_dsh/vless-proxy/traffic", body: JSON.stringify({ action: "clearTraffic" }) });
  assert.equal(blocked.status, 403);
  assert.equal(calls.clear, 0);
  const crossOrigin = await call(handler, { method: "POST", url: "/_dsh/vless-proxy/traffic", headers: { [PROXY_HEADER]: "1", origin: "https://evil.example" }, body: JSON.stringify({ action: "clearTraffic" }) });
  assert.equal(crossOrigin.status, 403);
  const cleared = await call(handler, { method: "POST", url: "/_dsh/vless-proxy/traffic", headers: { [PROXY_HEADER]: "1" }, body: JSON.stringify({ action: "clearTraffic" }) });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.json.cleared, true);
  assert.equal(calls.clear, 1);
  assert.equal((await call(handler, { method: "DELETE", url: "/_dsh/vless-proxy/traffic" })).status, 405);
});
