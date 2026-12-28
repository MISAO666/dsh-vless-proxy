import test from "node:test";
import assert from "node:assert/strict";
import { Response as UndiciResponse } from "undici";
import { createFetchWrapper, extractRequestUrl, prepareProxiedRequest, trackTrafficResponse, VlessProxyError } from "../lib/proxy-fetch.js";

test("extractRequestUrl supports strings, URL objects, and Request-like inputs", () => {
  assert.equal(extractRequestUrl("https://example.com/a"), "https://example.com/a");
  assert.equal(extractRequestUrl(new URL("https://example.com/b")), "https://example.com/b");
  assert.equal(extractRequestUrl(new Request("https://example.com/c")), "https://example.com/c");
});

test("prepares string/URL requests with normalized headers and JSON body", async () => {
  const prepared = await prepareProxiedRequest("https://api.example.com/v1/chat", {
    method: "post",
    headers: new Headers({ authorization: "Bearer test", "content-type": "application/json" }),
    body: JSON.stringify({ hello: "world" }),
  });
  assert.equal(prepared.url, "https://api.example.com/v1/chat");
  assert.equal(prepared.init.method, "POST");
  assert.equal(prepared.init.body, JSON.stringify({ hello: "world" }));
  assert.deepEqual(prepared.init.headers.find(([name]) => name.toLowerCase() === "authorization"), ["authorization", "Bearer test"]);
});

test("clones Request bodies and preserves method, headers, and signal", async () => {
  const controller = new AbortController();
  const request = new Request("https://api.example.com/submit", {
    method: "POST",
    headers: { "x-test": "yes", "content-type": "text/plain" },
    body: "payload",
    signal: controller.signal,
  });
  const prepared = await prepareProxiedRequest(request, undefined);
  assert.equal(prepared.url, "https://api.example.com/submit");
  assert.equal(prepared.init.method, "POST");
  assert.equal(Buffer.from(prepared.init.body).toString(), "payload");
  // Request wraps the caller's signal in its own dependent AbortSignal; the
  // wrapper must preserve that request signal and forward aborts to it.
  assert.equal(prepared.init.signal, request.signal);
  controller.abort("test-abort");
  assert.equal(prepared.init.signal.aborted, true);
  assert.deepEqual(Object.fromEntries(prepared.init.headers), { "content-type": "text/plain", "x-test": "yes" });
  assert.equal(request.bodyUsed, false);
});

test("normalizes URLSearchParams, Blob, and FormData bodies for external undici", async () => {
  const params = await prepareProxiedRequest("https://api.example.com/form", { method: "POST", body: new URLSearchParams({ a: "1", b: "two" }) });
  assert.equal(params.init.body, "a=1&b=two");
  assert.ok(params.init.headers.some(([name, value]) => name === "content-type" && value.includes("x-www-form-urlencoded")));

  const blob = await prepareProxiedRequest("https://api.example.com/blob", { method: "PUT", body: new Blob(["abc"], { type: "text/plain" }) });
  assert.equal(Buffer.from(blob.init.body).toString(), "abc");
  assert.deepEqual(blob.init.headers.find(([name]) => name === "content-type"), ["content-type", "text/plain"]);

  const form = new FormData();
  form.append("name", "dsh");
  form.append("file", new Blob(["file-bytes"], { type: "text/plain" }), "note.txt");
  const multipart = await prepareProxiedRequest("https://api.example.com/upload", { method: "POST", body: form });
  const contentType = multipart.init.headers.find(([name]) => name === "content-type")?.[1] || "";
  assert.match(contentType, /^multipart\/form-data; boundary=----dshvless/);
  const text = Buffer.from(multipart.init.body).toString("utf8");
  assert.match(text, /name="name"/);
  assert.match(text, /name="file"; filename="note.txt"/);
  assert.match(text, /file-bytes/);
});

test("GET/HEAD drop bodies and caller init wins over Request fields", async () => {
  const request = new Request("https://api.example.com/get", { method: "GET", headers: { "x-original": "1" } });
  const prepared = await prepareProxiedRequest(request, { method: "POST", headers: { "x-override": "2" }, body: "new" });
  assert.equal(prepared.init.method, "POST");
  assert.deepEqual(prepared.init.headers, [["x-override", "2"]]);
  assert.equal(prepared.init.body, "new");
  const head = await prepareProxiedRequest("https://api.example.com/head", { method: "HEAD", body: "ignored" });
  assert.equal("body" in head.init, false);
});

test("wrapper delegates bypassed requests untouched and waits for pending routes", async () => {
  let originalCalls = 0;
  const originalFetch = async (input, init) => { originalCalls++; return { marker: "direct", input, init }; };
  const direct = createFetchWrapper({ originalFetch, resolveRoute: () => null });
  const init = { headers: { a: "b" } };
  const response = await direct("https://local.example/", init);
  assert.equal(response.marker, "direct");
  assert.equal(response.init, init);
  assert.equal(originalCalls, 1);

  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  const fakeAgent = { name: "agent" };
  let observed = null;
  const originalFetch2 = async () => { throw new Error("must not fall back to direct"); };
  const wrapped = createFetchWrapper({
    originalFetch: originalFetch2,
    resolveRoute: (input) => {
      observed = extractRequestUrl(input);
      return { wait, getAgent: () => fakeAgent };
    },
  });
  // Verify the wait is honored without requiring a live network: an invalid URL
  // is prepared only after release, and errors come from undici, not direct fetch.
  const pending = wrapped("not a valid URL");
  let settled = false;
  pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(settled, false);
  assert.equal(observed, "not a valid URL");
  release();
  await assert.rejects(pending);
});

test("wrapper fails closed with a clear error when the enabled engine is not ready", async () => {
  let called = false;
  const wrapped = createFetchWrapper({
    originalFetch: async () => { called = true; return new Response("leak"); },
    resolveRoute: () => ({ error: new VlessProxyError("VLESS proxy is enabled but unavailable"), getAgent: () => null }),
  });
  await assert.rejects(wrapped("https://api.example.com/"), /enabled but unavailable/);
  assert.equal(called, false);
});

test("tracked response streams to the caller while counting downloaded bytes exactly once", async () => {
  const seen = { respond: null, downloads: [], finishes: [] };
  const tracker = {
    respond(value) { seen.respond = value; },
    addDownload(value) { seen.downloads.push(value); },
    finish(options) { seen.finishes.push(options); },
  };
  const encoder = new TextEncoder();
  const original = new UndiciResponse(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode("hello"));
      controller.enqueue(encoder.encode("world!"));
      controller.close();
    },
  }), { status: 201, headers: { "content-type": "text/plain" } });
  const wrapped = trackTrafficResponse(original, tracker);
  assert.equal(wrapped.status, 201);
  assert.equal(await wrapped.text(), "helloworld!");
  assert.deepEqual(seen.respond, { status: 201, ok: true, contentType: "text/plain" });
  assert.deepEqual(seen.downloads, [5, 6]);
  assert.equal(seen.finishes.length, 1);
  assert.deepEqual(seen.finishes[0], {});
});

test("tracked response reports stream failures and bodyless responses", async () => {
  const failed = { respond: null, downloads: [], finishes: [] };
  const tracker = {
    respond(value) { failed.respond = value; },
    addDownload(value) { failed.downloads.push(value); },
    finish(options) { failed.finishes.push(options); },
  };
  let first = true;
  const original = new UndiciResponse(new ReadableStream({
    pull(controller) {
      if (first) { first = false; controller.enqueue(new Uint8Array([1, 2])); }
      else controller.error(new Error("upstream stream broke"));
    },
  }), { status: 200 });
  const wrapped = trackTrafficResponse(original, tracker);
  await assert.rejects(wrapped.text(), /upstream stream broke/);
  assert.deepEqual(failed.downloads, [2]);
  assert.equal(failed.finishes.length, 1);
  assert.match(failed.finishes[0].error.message, /upstream stream broke/);

  const empty = { finishes: 0, respond: null };
  const emptyTracker = {
    respond(value) { empty.respond = value; },
    addDownload() {},
    finish() { empty.finishes += 1; },
  };
  const noBody = new UndiciResponse(null, { status: 204 });
  assert.equal(trackTrafficResponse(noBody, emptyTracker), noBody);
  assert.equal(empty.finishes, 1);
  assert.equal(empty.respond.status, 204);
});
