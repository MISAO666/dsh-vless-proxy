// Fetch-compatible proxy transport. Non-proxied requests are delegated to the
// original global fetch untouched. Proxied requests are normalized and sent by
// undici's fetch through a loopback HTTP proxy (Xray) using ProxyAgent.
//
// The external undici Request/Response classes are intentionally not mixed with
// Node's built-in fetch classes: we rebuild a plain undici request from the
// standard fetch input so string/URL/Request inputs and streaming bodies work.
import crypto from "node:crypto";
import { fetch as undiciFetch, Response as UndiciResponse } from "undici";

export class VlessProxyError extends Error {
  constructor(message, code = "VLESS_PROXY_UNAVAILABLE") {
    super(message);
    this.name = "VlessProxyError";
    this.code = code;
  }
}

function isRequestLike(value) {
  return Boolean(value) && typeof value === "object" && typeof value.url === "string" && typeof value.clone === "function";
}

export function extractRequestUrl(input) {
  if (typeof input === "string") return input;
  if (input && typeof input === "object" && typeof input.url === "string") return input.url;
  return String(input);
}

function normalizeHeaders(source) {
  if (!source) return [];
  if (Array.isArray(source)) return source.map(([name, value]) => [String(name), String(value)]);
  if (typeof source.entries === "function") {
    const out = [];
    for (const [name, value] of source.entries()) out.push([String(name), String(value)]);
    return out;
  }
  if (typeof source === "object") {
    return Object.entries(source).filter(([, value]) => value !== undefined).map(([name, value]) => [String(name), String(value)]);
  }
  return [];
}

function hasHeader(headers, wanted) {
  const lower = wanted.toLowerCase();
  return headers.some(([name]) => String(name).toLowerCase() === lower);
}

function quoteDisposition(value) {
  return String(value).replace(/[\r\n"]/g, (ch) => (ch === '"' ? "%22" : ""));
}

async function encodeFormData(form) {
  const boundary = `----dshvless${crypto.randomBytes(12).toString("hex")}`;
  const chunks = [];
  for (const [name, value] of form.entries()) {
    let data;
    let filename = null;
    let type = null;
    if (typeof value === "string") {
      data = Buffer.from(value, "utf8");
    } else {
      data = Buffer.from(await value.arrayBuffer());
      filename = typeof value.name === "string" && value.name ? value.name : "blob";
      type = value.type || "application/octet-stream";
    }
    let head = `--${boundary}\r\nContent-Disposition: form-data; name="${quoteDisposition(name)}"`;
    if (filename !== null) head += `; filename="${quoteDisposition(filename)}"`;
    head += "\r\n";
    if (type !== null) head += `Content-Type: ${type.replace(/[\r\n]/g, "")}\r\n`;
    head += "\r\n";
    chunks.push(Buffer.from(head, "utf8"), data, Buffer.from("\r\n", "utf8"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, "utf8"));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

async function normalizeBody(body, headers) {
  if (body === undefined || body === null) return undefined;
  if (typeof body === "string" || Buffer.isBuffer(body) || body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return body;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) {
    if (!hasHeader(headers, "content-type")) headers.push(["content-type", "application/x-www-form-urlencoded;charset=UTF-8"]);
    return body.toString();
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    if (body.type && !hasHeader(headers, "content-type")) headers.push(["content-type", body.type]);
    return Buffer.from(await body.arrayBuffer());
  }
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    const encoded = await encodeFormData(body);
    if (!hasHeader(headers, "content-type")) headers.push(["content-type", encoded.contentType]);
    return encoded.body;
  }
  // ReadableStream / Node Readable / async iterable: pass through to undici.
  return body;
}

/**
 * Convert standard fetch arguments into an undici-compatible request.
 * Exported for unit tests.
 */
export async function prepareProxiedRequest(input, init) {
  const requestLike = isRequestLike(input);
  const url = extractRequestUrl(input);
  const options = init && typeof init === "object" ? init : {};
  const method = String(options.method ?? (requestLike ? input.method : "GET")).toUpperCase();
  const headers = normalizeHeaders(options.headers !== undefined ? options.headers : requestLike ? input.headers : undefined);
  let body = options.body;
  if (body === undefined && requestLike && input.body != null && method !== "GET" && method !== "HEAD") {
    // Clone so the caller's Request is not disturbed; a body can be consumed once.
    body = Buffer.from(await input.clone().arrayBuffer());
  }
  if (method === "GET" || method === "HEAD") body = undefined;
  body = await normalizeBody(body, headers);
  const out = { ...options, method, headers };
  if (body !== undefined) out.body = body;
  else delete out.body;
  if (options.signal === undefined && requestLike && input.signal) out.signal = input.signal;
  if (options.redirect === undefined && requestLike && input.redirect) out.redirect = input.redirect;
  return { url, init: out };
}

/**
 * Wrap a proxied response so downloaded bytes are counted as the caller
 * consumes the stream (including SSE). The original stream is never buffered.
 */
export function trackTrafficResponse(response, tracker) {
  try { tracker.respond({ status: response.status, ok: response.ok, contentType: response.headers.get("content-type") || "" }); } catch {}
  if (!response.body) {
    try { tracker.finish(); } catch {}
    return response;
  }
  const reader = response.body.getReader();
  let finished = false;
  const finishOnce = (options = {}) => {
    if (finished) return;
    finished = true;
    try { tracker.finish(options); } catch {}
  };
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          finishOnce();
          controller.close();
          return;
        }
        try { tracker.addDownload(value.byteLength); } catch {}
        controller.enqueue(value);
      } catch (error) {
        finishOnce({ error });
        controller.error(error);
      }
    },
    async cancel(reason) {
      try {
        await reader.cancel(reason);
      } catch (error) {
        finishOnce({ error });
        return;
      }
      finishOnce({ error: reason instanceof Error ? reason : new Error("response stream cancelled") });
    },
  });
  const wrapped = new UndiciResponse(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
  try {
    Object.defineProperty(wrapped, "url", { value: response.url, enumerable: true, configurable: true });
    Object.defineProperty(wrapped, "redirected", { value: response.redirected, enumerable: true, configurable: true });
  } catch {}
  return wrapped;
}

/**
 * @param {object} options
 * @param {typeof globalThis.fetch} options.originalFetch
 * @param {(input: any) => null | { agent?: any, wait?: Promise<any>, getAgent?: () => any, error?: Error, nodeLabel?: string }} options.resolveRoute
 * @param {{ begin: (meta: object) => any }} [options.traffic] optional traffic ledger
 */
export function createFetchWrapper({ originalFetch, resolveRoute, traffic }) {
  return async function vlessFetchWrapper(input, init) {
    const route = resolveRoute(input);
    if (!route) return originalFetch(input, init);
    if (route.wait) {
      try { await route.wait; } catch {}
    }
    const agent = route.getAgent ? route.getAgent() : route.agent;
    if (!agent) {
      throw route.error || new VlessProxyError("VLESS proxy is enabled but not ready; check Settings → VLESS API proxy for the engine error.");
    }
    const prepared = await prepareProxiedRequest(input, init);
    let tracker = null;
    if (traffic && typeof traffic.begin === "function") {
      try {
        tracker = traffic.begin({
          method: prepared.init.method,
          url: prepared.url,
          body: prepared.init.body,
          nodeLabel: route.nodeLabel || "",
        });
      } catch {}
    }
    try {
      const response = await undiciFetch(prepared.url, { ...prepared.init, dispatcher: agent });
      return tracker ? trackTrafficResponse(response, tracker) : response;
    } catch (error) {
      if (tracker) {
        try { tracker.finish({ error }); } catch {}
      }
      throw error;
    }
  };
}
