import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  TrafficStore, DAY_MS, bodyByteLength, localDateKey, sanitizeTrafficError, sanitizeTrafficUrl,
} from "../lib/traffic-store.js";

test("traffic URL sanitizer strips credentials, query strings, and fragments", () => {
  const target = sanitizeTrafficUrl("https://user:password@api.example.com:8443/v1/chat/completions?api_key=secret#fragment");
  assert.deepEqual(target, {
    scheme: "https",
    host: "api.example.com:8443",
    hostname: "api.example.com",
    path: "/v1/chat/completions",
    url: "https://api.example.com:8443/v1/chat/completions",
  });
  assert.equal(JSON.stringify(target).includes("secret"), false);
  assert.equal(JSON.stringify(target).includes("password"), false);
});

test("bodyByteLength handles known bodies and reports unknown streams", () => {
  assert.equal(bodyByteLength(undefined), 0);
  assert.equal(bodyByteLength("héllo"), 6);
  assert.equal(bodyByteLength(Buffer.from([1, 2, 3, 4])), 4);
  assert.equal(bodyByteLength(new Uint8Array([1, 2, 3])), 3);
  assert.equal(bodyByteLength(new ArrayBuffer(7)), 7);
  assert.equal(bodyByteLength(new ReadableStream({ start(controller) { controller.close(); } })), null);
});

test("traffic error sanitizer strips URL query/userinfo and token-like values", () => {
  const sanitized = sanitizeTrafficError("POST https://user:secret@api.example.com/v1/chat?api_key=topsecret failed with npm_abcdefghijklmnop and sk-abcdefghijk");
  assert.match(sanitized, /https:\/\/api\.example\.com/);
  assert.equal(sanitized.includes("topsecret"), false);
  assert.equal(sanitized.includes("user:secret"), false);
  assert.equal(sanitized.includes("npm_abcdefghijklmnop"), false);
  assert.equal(sanitized.includes("sk-abcdefghijk"), false);
});

test("unknown streamed upload lengths stay zero but are counted as unknown in the summary", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-unknown-upload-"));
  const store = new TrafficStore({ dir, flushDelayMs: 60_000 });
  try {
    const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); controller.close(); } });
    const handle = store.begin({ method: "POST", url: "https://upload.example.com/blob", body: stream });
    handle.respond({ status: 200, ok: true });
    handle.addDownload(4);
    handle.finish();
    const q = store.query({ days: 7 });
    assert.equal(q.summary.requests, 1);
    assert.equal(q.summary.uploadBytes, 0);
    assert.equal(q.summary.downloadBytes, 4);
    assert.equal(q.summary.uploadUnknownRequests, 1);
    assert.equal(q.entries[0].uploadUnknown, true);
  } finally {
    await store.dispose();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("traffic ledger records metadata and bytes, persists, and never stores content or query secrets", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-traffic-"));
  let now = Date.now();
  const store = new TrafficStore({ dir, now: () => now, flushDelayMs: 60_000 });
  try {
    const ok = store.begin({ method: "post", url: "https://api.example.com/v1/chat?api_key=secret", body: "hello", nodeLabel: "SG Premium" });
    now += 50;
    ok.respond({ status: 200, ok: true, contentType: "text/event-stream; charset=utf-8" });
    ok.addDownload(100);
    now += 100;
    ok.finish();

    const failed = store.begin({ method: "GET", url: "https://api.example.com/v1/models?token=secret2", nodeLabel: "SG Premium" });
    now += 25;
    failed.respond({ status: 500, ok: false, contentType: "application/json" });
    failed.addDownload(20);
    failed.finish();

    const q = store.query({ days: 7, limit: 10 });
    assert.equal(q.summary.requests, 2);
    assert.equal(q.summary.success, 1);
    assert.equal(q.summary.errors, 1);
    assert.equal(q.summary.successRate, 0.5);
    assert.equal(q.summary.uploadBytes, 5);
    assert.equal(q.summary.downloadBytes, 120);
    assert.equal(q.summary.totalBytes, 125);
    assert.equal(q.entries.length, 2);
    assert.equal(q.entries[0].status, 500);
    assert.equal(q.entries[0].ok, false);
    assert.equal(q.entries[0].url, "https://api.example.com/v1/models");
    assert.equal(q.entries[1].streaming, true);
    assert.equal(q.entries[1].headersMs, 50);
    assert.equal(q.entries[1].durationMs, 150);
    assert.equal(q.entries[1].node, "SG Premium");
    assert.equal(q.daily.length, 7);
    assert.equal(q.hosts.length, 1);
    assert.equal(q.hosts[0].host, "api.example.com");
    assert.equal(q.hosts[0].requests, 2);
    assert.equal(q.hosts[0].totalBytes, 125);
    const serialized = JSON.stringify(q);
    assert.equal(serialized.includes("secret"), false);
    assert.equal(serialized.includes("hello"), false);

    await store.flush();
    const file = path.join(dir, `${localDateKey(now)}.jsonl`);
    assert.equal(fs.existsSync(file), true);
    const persisted = fs.readFileSync(file, "utf8");
    assert.equal(persisted.includes("api_key"), false);
    assert.equal(persisted.includes("hello"), false);
    assert.equal(persisted.trim().split("\n").length, 2);
    await store.dispose();

    const reloaded = new TrafficStore({ dir, now: () => now });
    try {
      const again = reloaded.query({ days: 7 });
      assert.equal(again.summary.requests, 2);
      assert.equal(again.summary.totalBytes, 125);
      assert.equal(again.entries[0].durationMs, 25);
      await reloaded.clear();
      assert.equal(reloaded.query({ days: 7 }).summary.requests, 0);
      assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith(".jsonl")), []);
    } finally {
      await reloaded.dispose();
    }
  } finally {
    await store.dispose().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("traffic ledger keeps only the rolling seven-day window and prunes old daily files", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-retention-"));
  const base = Date.now();
  let now = base;
  const store = new TrafficStore({ dir, now: () => now, flushDelayMs: 60_000 });
  try {
    const old = store.begin({ method: "GET", url: "https://old.example.com/a" });
    old.respond({ status: 200, ok: true });
    old.finish();
    await store.flush();

    now = base + 6 * DAY_MS;
    const recent = store.begin({ method: "GET", url: "https://recent.example.com/b", body: "abc" });
    recent.respond({ status: 200, ok: true });
    recent.addDownload(9);
    recent.finish();
    await store.flush();
    await store.dispose();

    now = base + 8 * DAY_MS;
    const reloaded = new TrafficStore({ dir, now: () => now });
    try {
      const q = reloaded.query({ days: 7 });
      assert.equal(q.summary.requests, 1);
      assert.equal(q.summary.uploadBytes, 3);
      assert.equal(q.summary.downloadBytes, 9);
      assert.equal(q.entries[0].host, "recent.example.com");
      assert.equal(q.daily.length, 7);
      assert.equal(q.daily.reduce((sum, day) => sum + day.requests, 0), 1);
      const files = fs.readdirSync(dir).filter((name) => name.endsWith(".jsonl"));
      assert.equal(files.includes(`${localDateKey(base)}.jsonl`), false);
      assert.equal(files.includes(`${localDateKey(base + 6 * DAY_MS)}.jsonl`), true);
    } finally {
      await reloaded.dispose();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
