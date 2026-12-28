import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createEngine } from "../lib/engine.js";
import { createFetchWrapper, VlessProxyError } from "../lib/proxy-fetch.js";
import { DEFAULT_MIRROR } from "../lib/config.js";
import { findTestCore, startTargetServer, startTestVlessServer } from "./helpers.mjs";

const UUID = "11111111-1111-4111-8111-111111111111";
const corePath = findTestCore();

test("real Xray VLESS round trip: JSON POST, streaming SSE, probe, fail-closed", { skip: !corePath && "Xray-core test binary not available", timeout: 120_000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-engine-"));
  const target = await startTargetServer();
  t.after(async () => {
    await target.stop().catch(() => {});
    fs.rmSync(root, { recursive: true, force: true });
  });

  for (const security of ["plain", "tls"]) {
    await t.test(`security=${security}`, async (st) => {
      const server = await startTestVlessServer({ corePath, uuid: UUID, security, tempDir: root });
      const engine = createEngine({ root, env: { ...process.env, DSH_VLESS_XRAY: corePath }, report: () => {} });
      st.after(async () => {
        await engine.dispose().catch(() => {});
        await server.stop().catch(() => {});
      });
      const cfg = { enabled: true, nodes: [server.uri], selectedNode: 0, downloadMirror: DEFAULT_MIRROR };
      const status = await engine.apply(cfg);
      assert.equal(status.phase, "running", status.error || status.message);
      assert.ok(status.pid > 0);
      assert.ok(status.localPort > 0);
      assert.equal(status.node.security, security === "tls" ? "tls" : "none");
      assert.equal(engine.getAgent() !== null, true);

      const wrapper = createFetchWrapper({
        originalFetch: (input, init) => fetch(input, init),
        resolveRoute: () => {
          const agent = engine.getAgent();
          return agent ? { agent } : { error: new VlessProxyError("not ready"), getAgent: () => null };
        },
      });

      const before = target.requests.length;
      const posted = await wrapper(`${target.url}/echo?via=vless`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-test": "through-vless" },
        body: JSON.stringify({ hello: "vless", security }),
      });
      assert.equal(posted.status, 200);
      const json = await posted.json();
      assert.equal(json.method, "POST");
      assert.equal(json.url, "/echo?via=vless");
      assert.equal(json.header, "through-vless");
      assert.equal(JSON.parse(json.body).hello, "vless");
      assert.equal(target.requests.length, before + 1);

      // Request input is cloned and sent through the proxy without consuming the caller's body.
      const request = new Request(`${target.url}/request-input`, {
        method: "POST",
        headers: { "x-test": "request-object" },
        body: "request-body",
      });
      const fromRequest = await wrapper(request);
      assert.equal(fromRequest.status, 200);
      assert.equal((await fromRequest.json()).body, "request-body");
      assert.equal(request.bodyUsed, false);

      // Streaming response: first SSE event must arrive before the delayed end.
      const sse = await wrapper(`${target.url}/sse`);
      assert.equal(sse.status, 200);
      const reader = sse.body.getReader();
      const decoder = new TextDecoder();
      const firstReadAt = Date.now();
      const first = await reader.read();
      const firstAt = Date.now();
      let text = first.done ? "" : decoder.decode(first.value, { stream: true });
      assert.match(text, /data: first/);
      let endedAt = firstAt;
      while (true) {
        const next = await reader.read();
        if (next.done) { endedAt = Date.now(); break; }
        text += decoder.decode(next.value, { stream: true });
        endedAt = Date.now();
      }
      assert.match(text, /data: second/);
      assert.match(text, /data: \[DONE\]/);
      assert.ok(endedAt - firstReadAt >= 60, "response arrived as a delayed stream rather than an instantly complete body");

      const probe = await engine.probe({ node: server.uri, probeUrl: `${target.url}/probe`, mirror: DEFAULT_MIRROR });
      assert.equal(probe.ok, true, probe.error);
      assert.equal(probe.status, 200);
      assert.ok(probe.latencyMs >= 0);
      assert.equal(probe.target, `127.0.0.1:${target.port}`);

      // With the remote VLESS server gone the wrapped call must not silently go direct.
      await server.stop();
      let failedClosed = false;
      try {
        const afterStop = await wrapper(`${target.url}/after-stop`);
        if (afterStop.status >= 500) failedClosed = true;
        await afterStop.body?.cancel();
      } catch {
        failedClosed = true;
      }
      assert.equal(failedClosed, true, "wrapped request must fail when the VLESS server is unreachable");
      const direct = await fetch(`${target.url}/direct-proof`);
      assert.equal(direct.status, 200);
      await direct.text();

      const off = await engine.dispose();
      assert.equal(off.phase, "off");
      assert.equal(engine.getAgent(), null);
    });
  }
});
