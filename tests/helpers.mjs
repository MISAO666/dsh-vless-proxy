// Shared helpers for local integration tests. No external network or public
// VLESS node is required: a second Xray process acts as the VLESS server and a
// local HTTP server acts as the API target.
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findCore } from "../lib/core.js";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.resolve(here, "..");

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

export async function waitForPort(port, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await new Promise((resolve) => {
      const socket = net.createConnection({ host: "127.0.0.1", port });
      socket.once("connect", () => { socket.destroy(); resolve(true); });
      socket.once("error", () => { socket.destroy(); resolve(false); });
    });
    if (ok) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`port ${port} did not open`);
}

export async function killChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  try { child.kill(); } catch {}
  const timed = await Promise.race([exited.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 2000))]);
  if (!timed) {
    try { child.kill("SIGKILL"); } catch {}
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1000))]);
  }
}

export function findTestCore() {
  const candidates = [
    process.env.DSH_VLESS_XRAY,
    path.join(projectRoot, ".runtime", "xray-test", process.platform === "win32" ? "xray.exe" : "xray"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  try {
    const found = findCore();
    if (found) return found.path;
  } catch {}
  return null;
}

/**
 * Start a minimal VLESS server on loopback.
 * @param {object} options
 * @param {string} options.corePath
 * @param {string} options.uuid
 * @param {"plain"|"tls"} [options.security]
 */
export async function startTestVlessServer({ corePath, uuid, security = "plain", tempDir }) {
  const port = await getFreePort();
  const dir = tempDir || fs.mkdtempSync(path.join(projectRoot, ".runtime-test-"));
  fs.mkdirSync(dir, { recursive: true });
  const streamSettings = { network: "tcp", security: security === "tls" ? "tls" : "none" };
  if (security === "tls") {
    streamSettings.tlsSettings = {
      certificates: [{
        certificateFile: path.join(here, "fixtures", "test-cert.pem"),
        keyFile: path.join(here, "fixtures", "test-key.pem"),
      }],
    };
  }
  const config = {
    log: { loglevel: "info" },
    inbounds: [{
      tag: "test-vless-in",
      listen: "127.0.0.1",
      port,
      protocol: "vless",
      settings: { clients: [{ id: uuid, flow: "" }], decryption: "none" },
      streamSettings,
    }],
    // Xray v26's freedom outbound blocks private targets by default. The test
    // server explicitly allows its loopback target; production nodes use
    // their normal outbound settings and never include this fixture rule.
    outbounds: [{ tag: "direct", protocol: "freedom", settings: { firewall: [{ action: "allow", ip: ["127.0.0.1/32"] }] } }],
  };
  const configFile = path.join(dir, `server-${port}.json`);
  fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
  const child = spawn(corePath, ["run", "-c", configFile], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  await waitForPort(port);
  let params = "encryption=none&security=none&type=tcp";
  if (security === "tls") {
    const certPem = fs.readFileSync(path.join(here, "fixtures", "test-cert.pem"));
    const pin = crypto.createHash("sha256").update(new crypto.X509Certificate(certPem).raw).digest("hex");
    params = `encryption=none&security=tls&sni=localhost&fp=chrome&pcs=${pin}&type=tcp`;
  }
  const uri = `vless://${uuid}@127.0.0.1:${port}?${params}#Local%20test%20${security}`;
  return {
    port,
    uri,
    child,
    output: () => output,
    async stop() { await killChild(child); },
  };
}

/** Local HTTP/SSE target used to exercise the proxied fetch path. */
export async function startTargetServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });
      if (req.url === "/sse") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
        res.write("data: first\n\n");
        setTimeout(() => { res.write("data: second\n\n"); res.end("data: [DONE]\n\n"); }, 80);
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, method: req.method, url: req.url, body, header: req.headers["x-test"] || "" }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    port,
    url: `http://127.0.0.1:${port}`,
    requests,
    async stop() {
      const closed = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections?.();
      await closed;
    },
  };
}
