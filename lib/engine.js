// Lifecycle owner for the Xray-core child process and the loopback HTTP proxy
// inbound. One engine belongs to one Host plugin activation. All mutations are
// serialized; status reads are snapshots safe to serialize to the settings UI.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn as nodeSpawn } from "node:child_process";
import { fetch as directFetch, ProxyAgent } from "undici";
import { XRAY_VERSION, findCore, provisionCore } from "./core.js";
import { runtimeRoot } from "./config.js";
import { parseVlessUri, summarizeNode } from "./uri.js";
import { buildXrayConfig } from "./xray-config.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function errorText(error, fallback = "unknown error") {
  if (!error) return fallback;
  const parts = [];
  let current = error;
  for (let depth = 0; current && depth < 4; depth++) {
    const message = typeof current === "string" ? current : current.message;
    const code = current.code ? ` [${current.code}]` : "";
    if (message && !parts.includes(`${message}${code}`)) parts.push(`${message}${code}`);
    current = current.cause;
  }
  return parts.join(" ← ") || fallback;
}

function redact(text, node) {
  let out = String(text ?? "");
  if (node?.uuid) out = out.split(node.uuid).join("***").split(node.uuid.toUpperCase()).join("***");
  if (node?.publicKey) out = out.split(node.publicKey).join("***");
  return out;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function canConnect(port, timeoutMs = 250) {
  return new Promise((resolve) => {
    let settled = false;
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const done = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function waitForPort(port, childState, timeoutMs = 12_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childState.spawnError) throw childState.spawnError;
    if (childState.exited) throw new Error(`Xray-core exited during startup (${childState.exitDescription || "unknown status"})`);
    if (await canConnect(port)) return;
    await sleep(60);
  }
  throw new Error(`Xray-core did not open its local proxy on 127.0.0.1:${port} within ${timeoutMs} ms`);
}

async function readBoundedText(response, limit = 65536) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      const take = buf.subarray(0, limit - total);
      chunks.push(take);
      total += take.length;
      if (total >= limit) break;
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * @param {object} options
 * @param {string} [options.root] private runtime/cache directory
 * @param {typeof nodeSpawn} [options.spawnImpl] test seam
 */
export function createEngine({ root = runtimeRoot(), platform = process.platform, arch = process.arch, env = process.env, spawnImpl = nodeSpawn, report = () => {} } = {}) {
  const runDir = path.join(root, "run");
  fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
  // Config files contain node credentials. Remove stale files from previous
  // crashed processes once they are old enough not to belong to another DSH.
  try {
    for (const name of fs.readdirSync(runDir)) {
      if (!/^config-.*\.json$/.test(name)) continue;
      const full = path.join(runDir, name);
      if (Date.now() - fs.statSync(full).mtimeMs > 24 * 60 * 60 * 1000) fs.rmSync(full, { force: true });
    }
  } catch {}

  let state = {
    phase: "off",
    message: "Proxy is off",
    node: null,
    pid: null,
    localPort: null,
    startedAt: null,
    error: null,
    logs: [],
    core: { phase: "missing", version: XRAY_VERSION, source: null, received: 0, total: 0, percent: null, message: null },
  };
  let child = null;
  let agent = null;
  let activeKey = null;
  let activeConfigFile = null;
  let activeNode = null;
  let stoppingChildren = new WeakSet();
  let disposed = false;
  let queue = Promise.resolve();
  let corePromise = null;
  let configSeq = 0;

  function snapshot() {
    return {
      ...state,
      node: state.node ? { ...state.node } : null,
      logs: [...state.logs],
      core: { ...state.core },
    };
  }

  function setState(patch) {
    state = { ...state, ...patch };
  }

  function appendLogs(stream, text) {
    if (!text) return;
    const clean = redact(String(text), activeNode).replace(/\r/g, "");
    const lines = clean.split("\n").map((line) => line.trimEnd()).filter(Boolean).map((line) => `[${stream}] ${line.slice(0, 500)}`);
    if (lines.length === 0) return;
    state = { ...state, logs: [...state.logs, ...lines].slice(-60) };
  }

  function refreshCoreState() {
    try {
      const found = findCore({ platform, arch, root, env });
      if (found) {
        setState({ core: { ...state.core, phase: "ready", source: found.source, message: null } });
        return found;
      }
      if (state.core.phase !== "error") setState({ core: { ...state.core, phase: "missing" } });
    } catch (error) {
      setState({ core: { ...state.core, phase: "error", message: errorText(error) } });
    }
    return null;
  }

  refreshCoreState();

  async function ensureCore(mirror) {
    const found = refreshCoreState();
    if (found) return found;
    if (corePromise) return corePromise;
    corePromise = (async () => {
      try {
        report("Xray-core is not installed yet; downloading the pinned release");
        const result = await provisionCore({
          platform,
          arch,
          root,
          env,
          mirror,
          onProgress: (p) => {
            const downloading = p.phase === "download" || p.phase === "extract";
            setState({
              core: {
                ...state.core,
                phase: p.phase === "ready" ? "ready" : downloading ? "downloading" : state.core.phase,
                source: p.source || state.core.source,
                received: p.received || 0,
                total: p.total || 0,
                percent: p.percent ?? null,
                message: p.phase === "extract" ? "Verifying and extracting Xray-core" : p.source === "official" ? "Mirror failed; downloading from official GitHub" : null,
              },
            });
          },
        });
        setState({ core: { ...state.core, phase: "ready", source: result.source, received: result.bytes || state.core.received, total: result.bytes || state.core.total, percent: 100, message: null } });
        report(`Xray-core ${XRAY_VERSION} ready (${result.source})`);
        return result;
      } catch (error) {
        const message = errorText(error);
        setState({ core: { ...state.core, phase: "error", message } });
        report(`Xray-core provisioning failed: ${message}`);
        throw error;
      } finally {
        corePromise = null;
      }
    })();
    return corePromise;
  }

  function removeConfigFile(file) {
    if (!file) return;
    try { fs.rmSync(file, { force: true }); } catch {}
  }

  function launch(corePath, config) {
    const configFile = path.join(runDir, `config-${process.pid}-${Date.now()}-${++configSeq}.json`);
    fs.writeFileSync(configFile, JSON.stringify(config, null, 2), { encoding: "utf8", mode: 0o600 });
    try { fs.chmodSync(configFile, 0o600); } catch {}
    const childState = { exited: false, exitDescription: "", spawnError: null };
    let proc;
    try {
      proc = spawnImpl(corePath, ["run", "-c", configFile], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } });
    } catch (error) {
      removeConfigFile(configFile);
      throw error;
    }
    if (!proc || !proc.pid) {
      removeConfigFile(configFile);
      throw new Error("failed to start Xray-core");
    }
    proc.stdout?.setEncoding?.("utf8");
    proc.stderr?.setEncoding?.("utf8");
    proc.stdout?.on?.("data", (chunk) => appendLogs("out", chunk));
    proc.stderr?.on?.("data", (chunk) => appendLogs("err", chunk));
    // Own the process immediately so an early exit during waitForPort is
    // observed by the same exit handler that owns later unexpected exits.
    child = proc;
    proc.once("error", (error) => {
      childState.spawnError = error;
      appendLogs("err", errorText(error));
    });
    proc.once("exit", (code, signal) => {
      childState.exited = true;
      childState.exitDescription = code !== null && code !== undefined ? `code ${code}` : signal ? `signal ${signal}` : "unknown status";
      if (child !== proc) return;
      child = null;
      activeKey = null;
      activeNode = null;
      const oldAgent = agent;
      agent = null;
      if (oldAgent) Promise.resolve(oldAgent.destroy()).catch(() => {});
      removeConfigFile(activeConfigFile);
      activeConfigFile = null;
      if (disposed || stoppingChildren.has(proc)) return;
      const last = state.logs.slice(-1)[0] || "";
      const message = `Xray-core exited unexpectedly (${childState.exitDescription})${last ? `: ${last}` : ""}`;
      setState({ phase: "error", message: "Proxy engine stopped unexpectedly", error: message, pid: null, localPort: null });
      report(message);
    });
    activeConfigFile = configFile;
    return { proc, childState };
  }

  async function stopInternal() {
    const oldAgent = agent;
    agent = null;
    if (oldAgent) {
      try { await oldAgent.destroy(); } catch {}
    }
    const proc = child;
    child = null;
    activeKey = null;
    activeNode = null;
    const configFile = activeConfigFile;
    activeConfigFile = null;
    if (proc) {
      stoppingChildren.add(proc);
      const exited = new Promise((resolve) => proc.once("exit", resolve));
      try { proc.kill(); } catch {}
      const timed = await Promise.race([exited.then(() => true), sleep(3000).then(() => false)]);
      if (!timed) {
        try { proc.kill("SIGKILL"); } catch {}
        await Promise.race([exited, sleep(1000)]);
      }
    }
    removeConfigFile(configFile);
    setState({ phase: "off", message: "Proxy is off", node: null, pid: null, localPort: null, startedAt: null, error: null, logs: [] });
  }

  function enqueue(operation) {
    const next = queue.then(operation, operation);
    queue = next.catch(() => {});
    return next;
  }

  /** Reconcile the running engine with the saved config. Never leaks direct on failure. */
  function apply(config) {
    return enqueue(async () => {
      if (disposed) return snapshot();
      if (!config?.enabled) {
        await stopInternal();
        return snapshot();
      }
      let node;
      try {
        if (!Array.isArray(config.nodes) || config.nodes.length === 0) throw new Error("no VLESS node is configured");
        node = parseVlessUri(config.nodes[config.selectedNode] ?? config.nodes[0]);
      } catch (error) {
        await stopInternal();
        const message = `Cannot start VLESS proxy: ${errorText(error)}`;
        setState({ phase: "error", message: "Proxy configuration is invalid", error: message, node: null });
        return snapshot();
      }
      const key = node.raw;
      if (state.phase === "running" && child && agent && activeKey === key) return snapshot();
      await stopInternal();
      activeNode = node;
      setState({
        phase: "starting",
        message: "Preparing Xray-core…",
        node: summarizeNode(node, config.selectedNode ?? 0),
        pid: null,
        localPort: null,
        startedAt: null,
        error: null,
        logs: [],
      });
      let core;
      try {
        core = await ensureCore(config.downloadMirror);
      } catch (error) {
        if (disposed) return snapshot();
        const message = `Xray-core unavailable: ${errorText(error)}`;
        setState({ phase: "error", message: "Could not prepare the VLESS engine", error: message, node: null });
        return snapshot();
      }
      if (disposed) return snapshot();
      let port;
      let launched;
      try {
        setState({ message: "Starting Xray-core…" });
        port = await getFreePort();
        const xrayConfig = buildXrayConfig(node, port);
        launched = launch(core.path, xrayConfig);
        await waitForPort(port, launched.childState);
        if (disposed) throw new Error("plugin disposed during startup");
        const nextAgent = new ProxyAgent({ uri: `http://127.0.0.1:${port}` });
        agent = nextAgent;
        activeKey = key;
        setState({
          phase: "running",
          message: "API requests are routed through VLESS",
          pid: launched.proc.pid,
          localPort: port,
          startedAt: Date.now(),
          error: null,
        });
        report(`VLESS proxy ready on 127.0.0.1:${port} via ${node.address}:${node.port} (${node.security}/${node.network})`);
      } catch (error) {
        if (launched?.proc) {
          const proc = launched.proc;
          stoppingChildren.add(proc);
          try { proc.kill(); } catch {}
          await Promise.race([new Promise((resolve) => proc.once("exit", resolve)), sleep(1000)]);
          if (child === proc) child = null;
          removeConfigFile(activeConfigFile);
          activeConfigFile = null;
        }
        if (disposed) return snapshot();
        const tail = state.logs.slice(-2).join(" | ");
        const message = `VLESS engine failed to start: ${errorText(error)}${tail ? ` (${tail})` : ""}`;
        activeKey = null;
        activeNode = null;
        setState({ phase: "error", message: "Could not start the VLESS engine", error: message, node: null, pid: null, localPort: null, startedAt: null });
        report(message);
      }
      return snapshot();
    });
  }

  /** Probe a node through a temporary Xray process, independent of the active engine. */
  async function probe({ node, probeUrl, mirror }) {
    let parsed;
    try {
      parsed = typeof node === "string" ? parseVlessUri(node) : node;
      if (!parsed || !parsed.uuid) throw new Error("missing VLESS node");
    } catch (error) {
      return { ok: false, error: `Invalid node: ${errorText(error)}` };
    }
    let core;
    try {
      core = await ensureCore(mirror);
    } catch (error) {
      return { ok: false, error: `Xray-core unavailable: ${errorText(error)}` };
    }
    let port;
    let proc;
    let tempAgent;
    let tempConfig = null;
    try {
      port = await getFreePort();
      const config = buildXrayConfig(parsed, port);
      tempConfig = path.join(runDir, `config-probe-${process.pid}-${Date.now()}-${++configSeq}.json`);
      fs.writeFileSync(tempConfig, JSON.stringify(config, null, 2), { encoding: "utf8", mode: 0o600 });
      try { fs.chmodSync(tempConfig, 0o600); } catch {}
      const childState = { exited: false, exitDescription: "", spawnError: null };
      proc = spawnImpl(core.path, ["run", "-c", tempConfig], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } });
      proc.stdout?.on?.("data", () => {});
      proc.stderr?.on?.("data", () => {});
      proc.once("error", (error) => { childState.spawnError = error; });
      proc.once("exit", (code, signal) => {
        childState.exited = true;
        childState.exitDescription = code !== null && code !== undefined ? `code ${code}` : signal ? `signal ${signal}` : "unknown status";
      });
      await waitForPort(port, childState);
      tempAgent = new ProxyAgent({ uri: `http://127.0.0.1:${port}` });
      const started = Date.now();
      const response = await directFetch(probeUrl, {
        dispatcher: tempAgent,
        signal: AbortSignal.timeout(15_000),
        headers: { "user-agent": "dsh-vless-proxy-probe/0.1.0" },
      });
      const latencyMs = Date.now() - started;
      const text = await readBoundedText(response, 65536);
      let exitIp = "";
      const ipMatch = text.match(/^ip=(.+)$/m);
      if (ipMatch) exitIp = ipMatch[1].trim().slice(0, 80);
      const ok = response.status >= 200 && response.status < 500;
      return {
        ok,
        status: response.status,
        latencyMs,
        exitIp,
        target: new URL(probeUrl).host,
        ...(ok ? {} : { error: `Probe target answered HTTP ${response.status}` }),
      };
    } catch (error) {
      return { ok: false, error: redact(errorText(error), parsed) };
    } finally {
      if (tempAgent) { try { await tempAgent.destroy(); } catch {} }
      if (proc) {
        const exited = new Promise((resolve) => proc.once("exit", resolve));
        try { proc.kill(); } catch {}
        const timed = await Promise.race([exited.then(() => true), sleep(2000).then(() => false)]);
        if (!timed) {
          try { proc.kill("SIGKILL"); } catch {}
          await Promise.race([exited, sleep(1000)]);
        }
      }
      removeConfigFile(tempConfig);
    }
  }

  /** Disable and wait for the child process to exit. */
  function dispose() {
    disposed = true;
    return enqueue(async () => {
      await stopInternal();
      return snapshot();
    });
  }

  return { apply, probe, dispose, status: snapshot, ensureCore, getAgent: () => agent };
}

export { errorText };
