// VLESS share-link parser. Produces the small, transport-neutral node shape
// consumed by xray-config.js. Secrets stay on the Host and never enter a summary.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLOWS = new Set(["xtls-rprx-vision"]);
const SECURITIES = new Set(["none", "tls", "reality"]);
const NETWORKS = new Set(["tcp", "ws", "grpc", "httpupgrade", "xhttp"]);

function parseQuery(raw) {
  const out = Object.create(null);
  if (!raw) return out;
  for (const part of raw.split("&")) {
    if (!part) continue;
    const at = part.indexOf("=");
    const rawKey = at === -1 ? part : part.slice(0, at);
    const rawValue = at === -1 ? "" : part.slice(at + 1);
    let key;
    let value;
    try {
      key = decodeURIComponent(rawKey).toLowerCase();
      // Share links use URI percent-encoding, not application/x-www-form-urlencoded.
      // Keeping literal "+" intact matters for base64 public keys and paths.
      value = decodeURIComponent(rawValue);
    } catch {
      throw new Error("contains malformed percent-encoding in its query");
    }
    if (key) out[key] = value;
  }
  return out;
}

function cleanRemark(raw) {
  return String(raw || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function hostLooksLikeIp(host) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":");
}

/**
 * Parse one standard VLESS share URI.
 * @param {string} input
 * @returns {object} parsed node; throws Error with a safe message on invalid input
 */
export function parseVlessUri(input) {
  const raw = String(input || "").trim();
  if (!/^vless:\/\//i.test(raw)) throw new Error("not a vless:// URI");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("is not a valid VLESS URI");
  }
  let uuid;
  try {
    uuid = decodeURIComponent(url.username);
  } catch {
    throw new Error("contains malformed percent-encoding in its UUID");
  }
  if (!UUID_RE.test(uuid)) throw new Error("UUID is missing or invalid (expected 8-4-4-4-12 hexadecimal)");

  let address = url.hostname;
  if (address.startsWith("[") && address.endsWith("]")) address = address.slice(1, -1);
  if (!address) throw new Error("server address is missing");
  const port = url.port ? Number(url.port) : 443;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("port is outside 1-65535");

  const p = parseQuery(url.search.startsWith("?") ? url.search.slice(1) : url.search);
  const encryption = (p.encryption || "none").toLowerCase();
  if (encryption !== "none") throw new Error(`unsupported encryption "${encryption}" (VLESS share links must use encryption=none)`);

  const security = (p.security || "none").toLowerCase();
  if (!SECURITIES.has(security)) throw new Error(`unsupported security "${security}" (supported: none, tls, reality)`);

  let network = (p.type || p.network || "tcp").toLowerCase();
  if (network === "raw") network = "tcp";
  else if (network === "websocket") network = "ws";
  else if (network === "gun") network = "grpc";
  else if (network === "splithttp") network = "xhttp";
  if (!NETWORKS.has(network)) {
    throw new Error(`unsupported transport "${network}" (supported: tcp, ws, grpc, httpupgrade, xhttp)`);
  }
  if (p.headerType && p.headerType.toLowerCase() !== "none") {
    throw new Error(`unsupported tcp headerType "${p.headerType}"`);
  }

  const flow = (p.flow || "").toLowerCase();
  if (flow) {
    if (!FLOWS.has(flow)) throw new Error(`unsupported flow "${p.flow}"`);
    if (network !== "tcp") throw new Error(`flow ${flow} requires transport tcp`);
    if (security !== "tls" && security !== "reality") throw new Error(`flow ${flow} requires TLS or REALITY`);
  }

  const host = p.host || "";
  const path = p.path || "/";
  const isIp = hostLooksLikeIp(address);
  const sni = p.sni || p.serverName || p.peer || (security === "reality" ? (host || (isIp ? "" : address)) : (isIp ? "" : address));
  const fingerprint = p.fp || p.fingerprint || "";
  if (fingerprint && !/^[a-z0-9_-]{1,32}$/i.test(fingerprint)) throw new Error("fingerprint contains invalid characters");
  const alpn = (p.alpn || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (alpn.some((item) => !/^[a-z0-9./_-]+$/i.test(item))) throw new Error("alpn contains invalid characters");
  const insecureRaw = p.allowinsecure ?? p.insecure ?? p.allow_insecure ?? "";
  const allowInsecure = insecureRaw === "1" || insecureRaw.toLowerCase() === "true";

  let publicKey = "";
  let shortId = "";
  let spiderX = "/";
  let pinnedPeerCertSha256 = "";
  let verifyPeerCertByName = "";
  if (security === "reality") {
    publicKey = p.pbk || p.publickey || p.publicKey || "";
    if (!/^[A-Za-z0-9_-]{42,44}={0,2}$/.test(publicKey)) {
      throw new Error("REALITY requires a valid pbk (x25519 public key)");
    }
    shortId = p.sid || "";
    if (!/^[0-9a-fA-F]{0,16}$/.test(shortId) || shortId.length % 2 !== 0) {
      throw new Error("REALITY sid must be 0-16 hexadecimal characters with an even length");
    }
    spiderX = p.spx || "/";
    if (!sni) throw new Error("REALITY requires sni (the camouflaged server name)");
    if (!fingerprint) {
      // Xray's REALITY client needs a uTLS fingerprint; chrome is the usual share-link default.
      // Keep the effective value explicit in the parsed node.
    }
  } else if (security === "tls") {
    // Xray-core v26 removed allowInsecure. Modern share links can pin the leaf
    // certificate with pcs (SHA-256 hex, comma separated) or verify an
    // additional name with vcn. The legacy allowInsecure flag is parsed for
    // diagnostics but never disables certificate verification.
    const rawPins = p.pcs || p.pinnedpeercertsha256 || "";
    if (rawPins) {
      const pins = rawPins.split(",").map((item) => item.trim().replaceAll(":", "").toLowerCase()).filter(Boolean);
      if (pins.length === 0 || pins.some((item) => !/^[0-9a-f]{64}$/.test(item))) {
        throw new Error("pcs must contain one or more SHA-256 certificate fingerprints (64 hexadecimal characters)");
      }
      pinnedPeerCertSha256 = pins.join(",");
    }
    const rawNames = p.vcn || p.verifypeercertbyname || "";
    if (rawNames) {
      const names = rawNames.split(",").map((item) => item.trim()).filter(Boolean);
      if (names.length === 0 || names.some((item) => !/^[a-z0-9._-]+$/i.test(item))) {
        throw new Error("vcn contains an invalid certificate verification name");
      }
      verifyPeerCertByName = names.join(",");
    }
  }

  let remark = "";
  if (url.hash && url.hash.length > 1) {
    try {
      remark = cleanRemark(decodeURIComponent(url.hash.slice(1)));
    } catch {
      remark = cleanRemark(url.hash.slice(1));
    }
  }

  const node = {
    raw,
    remark,
    uuid: uuid.toLowerCase(),
    address,
    port,
    encryption: "none",
    security,
    network,
    flow,
    sni: sni || "",
    fingerprint,
    alpn,
    allowInsecure,
    host,
    path,
    mode: p.mode || "",
    serviceName: p.serviceName || p.servicename || "",
    authority: p.authority || "",
    publicKey,
    shortId,
    spiderX,
    pinnedPeerCertSha256,
    verifyPeerCertByName,
  };
  return node;
}

/**
 * Parse a multiline node list. Blank lines and lines beginning with # are ignored.
 * Errors carry line numbers and never echo the URI (which contains credentials).
 */
export function parseNodeList(text) {
  const nodes = [];
  const errors = [];
  const source = String(text ?? "").replace(/^\uFEFF/, "");
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    try {
      nodes.push(parseVlessUri(line));
    } catch (error) {
      errors.push({ line: i + 1, error: String((error && error.message) || error) });
    }
  }
  return { nodes, errors };
}

/** Safe public metadata for the settings UI. Never includes UUID, pbk, sid, or raw URI. */
export function summarizeNode(node, index) {
  const endpoint = node.address.includes(":") ? `[${node.address}]:${node.port}` : `${node.address}:${node.port}`;
  return {
    index,
    remark: node.remark || `Node ${index + 1}`,
    server: node.address,
    port: node.port,
    endpoint,
    security: node.security,
    network: node.network,
    flow: node.flow || "",
  };
}

export function summarizeNodes(nodes) {
  return nodes.map((node, index) => summarizeNode(node, index));
}

/**
 * Stable identity for duplicate detection. Remarks and URI encoding do not
 * affect identity; connection credentials, transport and TLS parameters do.
 */
export function nodeIdentity(node) {
  return JSON.stringify([
    node.uuid,
    String(node.address || "").toLowerCase(),
    node.port,
    node.security,
    node.network,
    node.flow || "",
    String(node.sni || "").toLowerCase(),
    node.publicKey || "",
    node.shortId || "",
    String(node.host || "").toLowerCase(),
    node.path || "",
    node.mode || "",
    node.serviceName || "",
    node.authority || "",
    String(node.fingerprint || "").toLowerCase(),
    node.pinnedPeerCertSha256 || "",
    node.verifyPeerCertByName || "",
  ]);
}
