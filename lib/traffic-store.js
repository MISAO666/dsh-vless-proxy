// Seven-day traffic ledger for requests actually forwarded through VLESS.
// Metadata only: request/response bodies, headers, query strings and node
// credentials are never written here. Records are appended to local daily
// JSONL files under the plugin's private runtime directory.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const RETENTION_DAYS = 7;
export const RETENTION_MS = RETENTION_DAYS * DAY_MS;
export const DEFAULT_QUERY_LIMIT = 300;
export const MAX_QUERY_LIMIT = 2000;
const FILE_RE = /^(\d{4}-\d{2}-\d{2})\.jsonl$/;

export function localDateKey(ts) {
  const date = new Date(ts);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function startOfLocalDay(ts) {
  const date = new Date(ts);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Remove userinfo, query and fragment so URL secrets never enter the ledger. */
export function sanitizeTrafficUrl(raw) {
  try {
    const url = new URL(String(raw));
    const protocol = url.protocol.replace(/:$/, "");
    const host = url.host;
    const hostname = url.hostname;
    const pathname = url.pathname || "/";
    return {
      scheme: protocol,
      host,
      hostname,
      path: pathname,
      url: `${protocol}://${host}${pathname}`,
    };
  } catch {
    const withoutQuery = String(raw || "").split(/[?#]/, 1)[0].slice(0, 500);
    return { scheme: "", host: "", hostname: "", path: "", url: withoutQuery };
  }
}

export function bodyByteLength(body) {
  if (body === undefined || body === null) return 0;
  if (typeof body === "string") return Buffer.byteLength(body, "utf8");
  if (Buffer.isBuffer(body)) return body.length;
  if (body instanceof ArrayBuffer) return body.byteLength;
  if (ArrayBuffer.isView(body)) return body.byteLength;
  return null; // Unknown stream length.
}

function cleanText(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Error strings may echo URLs or token-like values; strip those before persistence. */
export function sanitizeTrafficError(value) {
  let text = cleanText(value, 800);
  text = text.replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^/\s@]+@)?([^/\s?#]+)[^\s]*/gi, "$1$3");
  text = text.replace(/\b(?:sk|ghp|gho|ghu|ghs|github_pat|npm|xox[baprs])_[A-Za-z0-9_-]{8,}\b/gi, "***");
  text = text.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/gi, "***");
  text = text.replace(/([?&](?:api[_-]?key|key|token|access[_-]?token|authorization)=)[^&\s]+/gi, "$1***");
  return text.slice(0, 400);
}

function safeRecord(value) {
  if (!value || typeof value !== "object") return null;
  if (typeof value.id !== "string" || typeof value.ts !== "number" || !Number.isFinite(value.ts)) return null;
  const number = (input) => (typeof input === "number" && Number.isFinite(input) && input >= 0 ? Math.round(input) : 0);
  return {
    id: value.id,
    ts: value.ts,
    method: cleanText(value.method || "GET", 16).toUpperCase(),
    scheme: cleanText(value.scheme, 16),
    host: cleanText(value.host, 260),
    hostname: cleanText(value.hostname, 260),
    path: cleanText(value.path, 1200),
    url: cleanText(value.url, 1600),
    node: cleanText(value.node, 100),
    status: number(value.status),
    ok: Boolean(value.ok),
    uploadBytes: number(value.uploadBytes),
    uploadUnknown: Boolean(value.uploadUnknown),
    downloadBytes: number(value.downloadBytes),
    headersMs: number(value.headersMs),
    durationMs: number(value.durationMs),
    contentType: cleanText(value.contentType, 120),
    streaming: Boolean(value.streaming),
    error: cleanText(value.error, 400),
    completed: true,
  };
}

/**
 * In-memory ring + append-only daily JSONL files. `now` is injectable for tests.
 */
export class TrafficStore {
  constructor({
    dir,
    retentionMs = RETENTION_MS,
    now = Date.now,
    maxMemory = 50000,
    flushDelayMs = 200,
    report = () => {},
  }) {
    if (!dir) throw new Error("TrafficStore requires a directory");
    this.dir = dir;
    this.retentionMs = retentionMs;
    this.now = now;
    this.maxMemory = maxMemory;
    this.flushDelayMs = flushDelayMs;
    this.report = report;
    this.records = [];
    this.pending = [];
    this.timer = null;
    this.flushChain = Promise.resolve();
    this.lastPruneDay = localDateKey(this.now());
    this.closed = false;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.load();
  }

  load() {
    const now = this.now();
    const cutoff = now - this.retentionMs;
    const cutoffDay = localDateKey(startOfLocalDay(cutoff));
    const loaded = [];
    let files = [];
    try { files = fs.readdirSync(this.dir); } catch (error) { this.report(`traffic: cannot list ${this.dir}: ${error.message}`); }
    for (const name of files) {
      const match = FILE_RE.exec(name);
      if (!match) continue;
      const full = path.join(this.dir, name);
      if (match[1] < cutoffDay) {
        try { fs.rmSync(full, { force: true }); } catch {}
        continue;
      }
      let text = "";
      try { text = fs.readFileSync(full, "utf8"); } catch (error) { this.report(`traffic: cannot read ${name}: ${error.message}`); continue; }
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const record = safeRecord(JSON.parse(line));
          if (record && record.ts >= cutoff && record.ts <= now + 60_000) loaded.push(record);
        } catch {}
      }
    }
    loaded.sort((a, b) => a.ts - b.ts);
    this.records = loaded.slice(-this.maxMemory);
  }

  pruneDisk(now = this.now()) {
    const cutoffDay = localDateKey(startOfLocalDay(now - this.retentionMs));
    try {
      for (const name of fs.readdirSync(this.dir)) {
        const match = FILE_RE.exec(name);
        if (match && match[1] < cutoffDay) {
          try { fs.rmSync(path.join(this.dir, name), { force: true }); } catch {}
        }
      }
    } catch {}
  }

  pruneMemory(now = this.now()) {
    const cutoff = now - this.retentionMs;
    if (this.records.length > 0 && this.records[0].ts < cutoff) {
      this.records = this.records.filter((record) => record.ts >= cutoff);
    }
    const today = localDateKey(now);
    if (today !== this.lastPruneDay) {
      this.lastPruneDay = today;
      this.pruneDisk(now);
    }
  }

  begin({ method = "GET", url = "", body, nodeLabel = "" } = {}) {
    const startedAt = this.now();
    const target = sanitizeTrafficUrl(url);
    const upload = bodyByteLength(body);
    const record = {
      id: crypto.randomUUID(),
      ts: startedAt,
      method: cleanText(method, 16).toUpperCase(),
      scheme: target.scheme,
      host: target.host,
      hostname: target.hostname,
      path: target.path,
      url: target.url,
      node: cleanText(nodeLabel, 100),
      status: 0,
      ok: false,
      uploadBytes: upload === null ? 0 : upload,
      uploadUnknown: upload === null,
      downloadBytes: 0,
      headersMs: 0,
      durationMs: 0,
      contentType: "",
      streaming: false,
      error: "",
      completed: false,
    };
    let done = false;
    const elapsed = () => Math.max(0, this.now() - startedAt);
    return {
      record,
      respond: ({ status = 0, ok = false, contentType = "" } = {}) => {
        if (done) return;
        record.status = Number.isFinite(Number(status)) ? Math.round(Number(status)) : 0;
        record.ok = Boolean(ok);
        record.contentType = cleanText(contentType, 120);
        record.streaming = /\btext\/event-stream\b/i.test(record.contentType);
        record.headersMs = Math.round(elapsed());
      },
      addDownload: (bytes) => {
        if (done) return;
        const value = Number(bytes);
        if (Number.isFinite(value) && value > 0) record.downloadBytes += Math.round(value);
      },
      finish: ({ error } = {}) => {
        if (done) return;
        done = true;
        record.durationMs = Math.round(elapsed());
        if (error !== undefined && error !== null && error !== "") {
          record.ok = false;
          record.error = sanitizeTrafficError(error && error.message ? error.message : error);
        }
        record.completed = true;
        this.add(record);
      },
    };
  }

  add(record) {
    if (this.closed) return;
    this.records.push(record);
    if (this.records.length > this.maxMemory) this.records.splice(0, this.records.length - this.maxMemory);
    this.pending.push({ day: localDateKey(record.ts), line: `${JSON.stringify(record)}\n` });
    this.pruneMemory(this.now());
    this.scheduleFlush();
  }

  scheduleFlush() {
    if (this.timer || this.closed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush().catch((error) => this.report(`traffic: flush failed: ${(error && error.message) || error}`));
    }, this.flushDelayMs);
    this.timer.unref?.();
  }

  flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.pending.length === 0) return this.flushChain;
    const batch = this.pending;
    this.pending = [];
    const byDay = new Map();
    for (const item of batch) {
      if (!byDay.has(item.day)) byDay.set(item.day, []);
      byDay.get(item.day).push(item.line);
    }
    const operation = this.flushChain.catch(() => {}).then(async () => {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      for (const [day, lines] of byDay) {
        await fs.promises.appendFile(path.join(this.dir, `${day}.jsonl`), lines.join(""), { encoding: "utf8", mode: 0o600 });
      }
    });
    this.flushChain = operation;
    return operation.catch((error) => {
      // Keep data for a later flush rather than silently dropping it.
      this.pending.unshift(...batch);
      throw error;
    });
  }

  async dispose() {
    this.closed = true;
    try { await this.flush(); } catch {}
  }

  async clear() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.pending = [];
    try { await this.flushChain; } catch {}
    this.records = [];
    try {
      for (const name of fs.readdirSync(this.dir)) {
        if (FILE_RE.test(name)) await fs.promises.rm(path.join(this.dir, name), { force: true });
      }
    } catch {}
  }

  query({ days = RETENTION_DAYS, limit = DEFAULT_QUERY_LIMIT } = {}) {
    const now = this.now();
    const windowDays = Math.min(RETENTION_DAYS, Math.max(1, Math.floor(Number(days) || RETENTION_DAYS)));
    const maxEntries = Math.min(MAX_QUERY_LIMIT, Math.max(1, Math.floor(Number(limit) || DEFAULT_QUERY_LIMIT)));
    this.pruneMemory(now);
    const cutoff = now - windowDays * DAY_MS;
    const active = this.records.filter((record) => record.ts >= cutoff && record.completed);
    const summary = { requests: active.length, success: 0, errors: 0, successRate: null, uploadBytes: 0, downloadBytes: 0, totalBytes: 0, uploadUnknownRequests: 0 };
    const dailyMap = new Map();
    for (let i = windowDays - 1; i >= 0; i--) {
      const date = new Date(now);
      const dayTs = new Date(date.getFullYear(), date.getMonth(), date.getDate() - i).getTime();
      const key = localDateKey(dayTs);
      dailyMap.set(key, { date: key, requests: 0, success: 0, errors: 0, uploadBytes: 0, downloadBytes: 0, totalBytes: 0 });
    }
    const hosts = new Map();
    const methods = new Map();
    for (const record of active) {
      if (record.ok) summary.success += 1; else summary.errors += 1;
      summary.uploadBytes += record.uploadBytes;
      if (record.uploadUnknown) summary.uploadUnknownRequests += 1;
      summary.downloadBytes += record.downloadBytes;
      summary.totalBytes += record.uploadBytes + record.downloadBytes;
      const day = dailyMap.get(localDateKey(record.ts));
      if (day) {
        day.requests += 1;
        if (record.ok) day.success += 1; else day.errors += 1;
        day.uploadBytes += record.uploadBytes;
        day.downloadBytes += record.downloadBytes;
        day.totalBytes += record.uploadBytes + record.downloadBytes;
      }
      const hostKey = record.host || "(unknown)";
      if (!hosts.has(hostKey)) hosts.set(hostKey, { host: hostKey, requests: 0, errors: 0, uploadBytes: 0, downloadBytes: 0, totalBytes: 0, lastAt: 0 });
      const host = hosts.get(hostKey);
      host.requests += 1;
      if (!record.ok) host.errors += 1;
      host.uploadBytes += record.uploadBytes;
      host.downloadBytes += record.downloadBytes;
      host.totalBytes += record.uploadBytes + record.downloadBytes;
      host.lastAt = Math.max(host.lastAt, record.ts);
      methods.set(record.method, (methods.get(record.method) || 0) + 1);
    }
    summary.successRate = summary.requests > 0 ? summary.success / summary.requests : null;
    const topHosts = [...hosts.values()].sort((a, b) => b.totalBytes - a.totalBytes || b.requests - a.requests || a.host.localeCompare(b.host)).slice(0, 12);
    const entries = active.slice(-maxEntries).reverse();
    return {
      generatedAt: now,
      windowDays,
      retentionDays: RETENTION_DAYS,
      summary,
      daily: [...dailyMap.values()],
      hosts: topHosts,
      methods: [...methods.entries()].map(([method, count]) => ({ method, count })).sort((a, b) => b.count - a.count),
      entries,
      totalEntries: active.length,
      truncated: active.length > entries.length,
      limit: maxEntries,
    };
  }
}
