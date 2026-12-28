// Translate a parsed VLESS share link into an Xray-core client config.
// The local inbound is a loopback-only, unauthenticated HTTP proxy; only the
// plugin's in-process fetch wrapper talks to it. The outbound is VLESS.

function tlsSettings(node) {
  const tls = {};
  if (node.sni) tls.serverName = node.sni;
  if (node.fingerprint) tls.fingerprint = node.fingerprint;
  if (Array.isArray(node.alpn) && node.alpn.length > 0) tls.alpn = [...node.alpn];
  // allowInsecure was removed in Xray-core v26. Never emit it. Pinning or
  // additional name verification are the supported replacements.
  if (node.pinnedPeerCertSha256) tls.pinnedPeerCertSha256 = node.pinnedPeerCertSha256;
  if (node.verifyPeerCertByName) tls.verifyPeerCertByName = node.verifyPeerCertByName;
  return tls;
}

function realitySettings(node) {
  return {
    serverName: node.sni,
    fingerprint: node.fingerprint || "chrome",
    publicKey: node.publicKey,
    shortId: node.shortId || "",
    spiderX: node.spiderX || "/",
  };
}

function transportSettings(node) {
  switch (node.network) {
    case "ws": {
      const ws = { path: node.path || "/" };
      if (node.host) {
        // Modern Xray reads the independent host field. Sending the legacy
        // headers.Host as well only produces a deprecation warning.
        ws.host = node.host;
      }
      return { wsSettings: ws };
    }
    case "grpc": {
      const grpc = { serviceName: node.serviceName || node.path || "" };
      if (node.authority || node.host) grpc.authority = node.authority || node.host;
      if (node.mode === "multi") grpc.multiMode = true;
      return { grpcSettings: grpc };
    }
    case "httpupgrade": {
      const hu = { path: node.path || "/" };
      if (node.host) hu.host = node.host;
      return { httpupgradeSettings: hu };
    }
    case "xhttp": {
      const xh = { path: node.path || "/", mode: node.mode || "auto" };
      if (node.host) xh.host = node.host;
      return { xhttpSettings: xh };
    }
    default:
      return {};
  }
}

/**
 * @param {object} node parsed VLESS node from uri.js
 * @param {number} localPort loopback port for the HTTP inbound
 */
export function buildXrayConfig(node, localPort) {
  if (!node || typeof node !== "object") throw new Error("missing parsed VLESS node");
  if (!Number.isInteger(localPort) || localPort < 1 || localPort > 65535) throw new Error("invalid local inbound port");

  const streamSettings = {
    network: node.network,
    security: node.security,
    ...transportSettings(node),
  };
  if (node.security === "tls") streamSettings.tlsSettings = tlsSettings(node);
  else if (node.security === "reality") streamSettings.realitySettings = realitySettings(node);

  return {
    log: { loglevel: "warning" },
    inbounds: [
      {
        tag: "api-http-in",
        listen: "127.0.0.1",
        port: localPort,
        protocol: "http",
        settings: { timeout: 0, allowTransparent: false },
      },
    ],
    outbounds: [
      {
        tag: "vless-out",
        protocol: "vless",
        // Xray-core v26.12.22 migrated VLESS outbound settings from the
        // historical nested vnext/users shape to this flat shape.
        settings: {
          address: node.address,
          port: node.port,
          id: node.uuid,
          encryption: "none",
          ...(node.flow ? { flow: node.flow } : {}),
        },
        streamSettings,
      },
    ],
    routing: {
      domainStrategy: "AsIs",
      rules: [{ type: "field", inboundTag: ["api-http-in"], outboundTag: "vless-out" }],
    },
  };
}

/** Redact credentials before a config (or a test failure) can reach logs. */
export function redactConfig(config) {
  const copy = structuredClone(config);
  for (const outbound of copy.outbounds || []) {
    if (outbound.settings && typeof outbound.settings === "object" && "id" in outbound.settings) outbound.settings.id = "***";
    if (outbound.streamSettings?.realitySettings) {
      outbound.streamSettings.realitySettings.publicKey = "***";
      outbound.streamSettings.realitySettings.shortId = "***";
    }
  }
  return copy;
}
