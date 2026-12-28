import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applySettingsPatch, defaults, loadConfig, normalizeBypass, normalizeMirror,
  normalizeProbeUrl, toConfig, withNodeText, writeConfig, DEFAULT_MIRROR,
} from "../lib/config.js";
import { shouldBypassHost } from "../lib/bypass.js";

const UUID = "11111111-1111-4111-8111-111111111111";
const NODE_A = `vless://${UUID}@one.example.com:443?security=tls&type=tcp#One`;
const NODE_B = `vless://${UUID}@two.example.com:8443?security=tls&type=ws&host=two.example.com&path=%2Fws#Two`;

test("defaults use gh-proxy and bypass loopback", () => {
  const d = defaults();
  assert.equal(d.enabled, false);
  assert.equal(d.downloadMirror, "https://gh-proxy.com/");
  assert.equal(d.probeUrl, "https://www.baidu.com/");
  assert.equal(shouldBypassHost("127.0.0.1", d.bypassHosts), true);
  assert.equal(shouldBypassHost("localhost", d.bypassHosts), true);
  assert.equal(shouldBypassHost("printer.local", d.bypassHosts), true);
  assert.equal(shouldBypassHost("api.openai.com", d.bypassHosts), false);
});

test("mirror, probe URL, and bypass validation", () => {
  assert.equal(normalizeMirror(""), DEFAULT_MIRROR);
  assert.equal(normalizeMirror("https://gh-proxy.com"), "https://gh-proxy.com/");
  assert.equal(normalizeMirror("https://mirror.example/proxy/"), "https://mirror.example/proxy/");
  assert.throws(() => normalizeMirror("file:///etc/passwd"), /http\(s\)/);
  assert.throws(() => normalizeMirror("https://x.example/?a=1"), /without query/);
  assert.equal(normalizeProbeUrl("https://example.com/trace"), "https://example.com/trace");
  assert.throws(() => normalizeProbeUrl("javascript:alert(1)"), /http\(s\)/);
  assert.deepEqual(normalizeBypass("localhost, .internal\n*.corp.example localhost"), ["localhost", ".internal", ".corp.example"]);
  assert.throws(() => normalizeBypass(["https://example.com/path"]), /invalid bypass/);
  assert.equal(shouldBypassHost("a.corp.example", [".corp.example"]), true);
  assert.equal(shouldBypassHost("corp.example", [".corp.example"]), true);
  assert.equal(shouldBypassHost("evilcorp.example", [".corp.example"]), false);
  assert.equal(shouldBypassHost("api.example.com", ["example.com"]), true);
});

test("enabling requires at least one valid node and clamps selection", () => {
  assert.throws(() => toConfig({ enabled: true, nodes: [] }), /at least one valid VLESS node/);
  const cfg = toConfig({ enabled: true, nodes: [NODE_A, NODE_B], selectedNode: 99 });
  assert.equal(cfg.selectedNode, 0);
  assert.equal(cfg.nodes.length, 2);
  assert.throws(() => toConfig({ nodes: ["vless://bad"] }), /node 1/);
});

test("node text replaces nodes, validates every line, and blank text keeps saved nodes", () => {
  let current = toConfig({ enabled: false, nodes: [NODE_A], selectedNode: 0 });
  assert.deepEqual(withNodeText(current, "").nodes, [NODE_A]);
  current = withNodeText(current, `# list\n${NODE_B}\n${NODE_A}`);
  assert.equal(current.nodes.length, 2);
  assert.throws(() => withNodeText(current, `${NODE_A}\nbroken`), (error) => error.nodeErrors?.[0]?.line === 2);
  const next = applySettingsPatch(current, { action: "save", enabled: true, selectedNode: 1, nodesText: "", bypassHosts: "localhost, .lan" });
  assert.equal(next.enabled, true);
  assert.equal(next.selectedNode, 1);
  assert.deepEqual(next.bypassHosts, ["localhost", ".lan"]);
  assert.throws(() => applySettingsPatch(current, { enabled: true, clearNodes: true }), /at least one valid VLESS node/);
});

test("writeConfig is atomic, round-trips, and loadConfig survives invalid manual lines", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-config-"));
  const file = path.join(dir, "vless-proxy.json");
  try {
    const written = writeConfig({ enabled: true, nodes: [NODE_A], selectedNode: 0, bypassHosts: ["localhost"], probeUrl: "https://example.com/trace" }, file);
    assert.deepEqual(loadConfig(file), written);
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(parsed.nodes[0], NODE_A);
    parsed.nodes.push("vless://broken");
    fs.writeFileSync(file, JSON.stringify(parsed));
    const loaded = loadConfig(file);
    assert.equal(loaded.nodes.length, 1);
    assert.equal(loaded.enabled, true);
    fs.writeFileSync(file, "{not json");
    const originalError = console.error;
    console.error = () => {};
    try { assert.equal(loadConfig(file).enabled, false); } finally { console.error = originalError; }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
