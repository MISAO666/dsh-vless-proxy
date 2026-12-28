import test from "node:test";
import assert from "node:assert/strict";
import { parseVlessUri, parseNodeList, summarizeNodes } from "../lib/uri.js";
import { buildXrayConfig, redactConfig } from "../lib/xray-config.js";

const UUID = "11111111-1111-4111-8111-111111111111";
const PBK = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

test("parses a common REALITY + Vision share link", () => {
  const node = parseVlessUri(`vless://${UUID}@hk.example.com:443?encryption=none&security=reality&sni=www.microsoft.com&fp=chrome&pbk=${PBK}&sid=a1b2&spx=%2F&flow=xtls-rprx-vision&type=tcp#%E9%A6%99%E6%B8%AF%2001`);
  assert.equal(node.remark, "香港 01");
  assert.equal(node.address, "hk.example.com");
  assert.equal(node.port, 443);
  assert.equal(node.security, "reality");
  assert.equal(node.network, "tcp");
  assert.equal(node.flow, "xtls-rprx-vision");
  assert.equal(node.sni, "www.microsoft.com");
  assert.equal(node.publicKey, PBK);
  assert.equal(node.shortId, "a1b2");
  assert.equal(node.spiderX, "/");
});

test("keeps literal plus signs in query values and handles IPv6, WS, and defaults", () => {
  const node = parseVlessUri(`vless://${UUID}@[2001:db8::1]:8443?encryption=none&security=reality&sni=example.com&pbk=${PBK}&spx=%2Fa+b&type=tcp`);
  assert.equal(node.address, "2001:db8::1");
  assert.equal(node.publicKey, PBK);
  assert.equal(node.spiderX, "/a+b");
  const ws = parseVlessUri(`vless://${UUID}@example.com?type=ws&security=tls&host=cdn.example.com&path=%2Fws%3Fed%3D2048&alpn=h2,http%2F1.1#WS`);
  assert.equal(ws.port, 443);
  assert.equal(ws.network, "ws");
  assert.equal(ws.path, "/ws?ed=2048");
  assert.equal(ws.host, "cdn.example.com");
  assert.deepEqual(ws.alpn, ["h2", "http/1.1"]);
});

test("rejects malformed or unsupported links without echoing credentials", () => {
  assert.throws(() => parseVlessUri(`vless://not-a-uuid@example.com:443?security=tls`), /UUID is missing or invalid/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?encryption=aes&security=tls`), /unsupported encryption/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=xtls`), /unsupported security/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?type=kcp&security=tls`), /unsupported transport/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=reality&sni=x.com&pbk=bad`), /valid pbk/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=reality&sni=x.com&pbk=${PBK}&sid=abc`), /even length/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=tls&type=ws&flow=xtls-rprx-vision`), /requires transport tcp/);
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=none&flow=xtls-rprx-vision`), /requires TLS or REALITY/);
});

test("multiline parser reports line numbers and summaries omit secrets", () => {
  const text = [
    `# comment`,
    `vless://${UUID}@one.example.com:443?security=tls&type=ws&host=one.example.com&path=%2Fa#One`,
    `not a link`,
    ``,
    `vless://${UUID}@[2001:db8::2]:443?security=reality&sni=example.com&pbk=${PBK}&sid=ab#Two`,
  ].join("\n");
  const parsed = parseNodeList(text);
  assert.equal(parsed.nodes.length, 2);
  assert.equal(parsed.errors.length, 1);
  assert.equal(parsed.errors[0].line, 3);
  assert.match(parsed.errors[0].error, /not a vless/);
  const summary = summarizeNodes(parsed.nodes);
  assert.equal(summary[0].remark, "One");
  assert.equal(summary[1].endpoint, "[2001:db8::2]:443");
  const serialized = JSON.stringify(summary);
  assert.equal(serialized.includes(UUID), false);
  assert.equal(serialized.includes(PBK), false);
  assert.equal(serialized.includes("vless://"), false);
});

test("generates the current flat VLESS outbound schema and redacts it", () => {
  const node = parseVlessUri(`vless://${UUID}@example.com:443?encryption=none&security=reality&sni=www.microsoft.com&fp=chrome&pbk=${PBK}&sid=a1b2&spx=%2F&flow=xtls-rprx-vision&type=tcp#R`);
  const config = buildXrayConfig(node, 18080);
  assert.equal(config.inbounds[0].listen, "127.0.0.1");
  assert.equal(config.inbounds[0].port, 18080);
  const outbound = config.outbounds[0];
  assert.equal(outbound.protocol, "vless");
  assert.equal(outbound.settings.address, "example.com");
  assert.equal(outbound.settings.port, 443);
  assert.equal(outbound.settings.id, UUID);
  assert.equal(outbound.settings.flow, "xtls-rprx-vision");
  assert.equal(outbound.settings.vnext, undefined);
  assert.equal(outbound.streamSettings.realitySettings.publicKey, PBK);
  const redacted = redactConfig(config);
  assert.equal(redacted.settings, undefined);
  assert.equal(redacted.outbounds[0].settings.id, "***");
  assert.equal(redacted.outbounds[0].streamSettings.realitySettings.publicKey, "***");
  assert.equal(JSON.stringify(redacted).includes(UUID), false);
  assert.equal(JSON.stringify(redacted).includes(PBK), false);
});

test("maps optional transports to their Xray settings blocks", () => {
  const ws = parseVlessUri(`vless://${UUID}@example.com:443?security=tls&type=ws&host=cdn.example.com&path=%2Fws`);
  assert.deepEqual(buildXrayConfig(ws, 1234).outbounds[0].streamSettings.wsSettings, { path: "/ws", host: "cdn.example.com" });
  const grpc = parseVlessUri(`vless://${UUID}@example.com:443?security=tls&type=grpc&serviceName=svc&mode=multi`);
  assert.deepEqual(buildXrayConfig(grpc, 1234).outbounds[0].streamSettings.grpcSettings, { serviceName: "svc", multiMode: true });
  const xhttp = parseVlessUri(`vless://${UUID}@example.com:443?security=tls&type=xhttp&path=%2Fx&host=x.example.com&mode=packet-up`);
  assert.deepEqual(buildXrayConfig(xhttp, 1234).outbounds[0].streamSettings.xhttpSettings, { path: "/x", mode: "packet-up", host: "x.example.com" });
});

test("TLS pins and verification names replace removed allowInsecure", () => {
  const pin = "ab".repeat(32);
  const node = parseVlessUri(`vless://${UUID}@example.com:443?security=tls&sni=example.com&allowInsecure=1&pcs=${pin}&vcn=example.com&type=tcp#Pinned`);
  assert.equal(node.allowInsecure, true);
  assert.equal(node.pinnedPeerCertSha256, pin);
  assert.equal(node.verifyPeerCertByName, "example.com");
  const tls = buildXrayConfig(node, 1234).outbounds[0].streamSettings.tlsSettings;
  assert.equal("allowInsecure" in tls, false);
  assert.equal(tls.pinnedPeerCertSha256, pin);
  assert.equal(tls.verifyPeerCertByName, "example.com");
  assert.throws(() => parseVlessUri(`vless://${UUID}@example.com:443?security=tls&pcs=not-a-hash`), /64 hexadecimal/);
});
