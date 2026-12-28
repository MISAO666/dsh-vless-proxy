// Post-install provisioning of the pinned Xray-core engine.
//
// The npm bundle stays small: no executable is shipped. On first enable the
// plugin downloads the official release zip, verifies its SHA-256 against the
// digest published in GitHub's release metadata, then extracts only the core
// executable into its private cache under $DSH_HOME/vless-proxy/core.
//
// Downloads use undici's module-scoped fetch (not globalThis.fetch), so the
// bootstrap request cannot loop back into the VLESS proxy it is bringing up.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fetch as directFetch } from "undici";
import { runtimeRoot } from "./config.js";

export const XRAY_VERSION = "v26.12.22";
export const XRAY_RELEASE = `https://github.com/XTLS/Xray-core/releases/download/${XRAY_VERSION}`;

// SHA-256 values come from the GitHub release asset metadata for v26.12.22.
export const XRAY_ASSETS = {
  "win32-x64": { asset: "Xray-windows-64.zip", binary: "xray.exe", sha256: "911102b2e68f91e38c44a54081657c25c586a1f4119a809b68e24c2e382a369d" },
  "win32-arm64": { asset: "Xray-windows-arm64-v8a.zip", binary: "xray.exe", sha256: "7617ed02a0cbe8c1257d042b3adc0ce480df148fbd60dce72259341e606811db" },
  "linux-x64": { asset: "Xray-linux-64.zip", binary: "xray", sha256: "70d9c5eaee8950b117c1a00ee118ae1e65d3bfd4217c7447a4b37b0cb9d7d34e" },
  "linux-arm64": { asset: "Xray-linux-arm64-v8a.zip", binary: "xray", sha256: "8285bb6947cd549abdee391ec022860bdf1230a410b4fc57bd2ecbedbe9c4bd6" },
  "darwin-x64": { asset: "Xray-macos-64.zip", binary: "xray", sha256: "feb840618e02b5df981a920f19b00222c5ff939dfde8e56ac2f7b2cf5a91e6da" },
  "darwin-arm64": { asset: "Xray-macos-arm64-v8a.zip", binary: "xray", sha256: "c3557df4142391c5d10e9f05ef35bd7ed5ea0bb6e6d847eeb03ec350db2f130d" },
};

export function platformKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

export function coreCachePath({ platform = process.platform, arch = process.arch, root = runtimeRoot() } = {}) {
  const info = XRAY_ASSETS[platformKey(platform, arch)];
  if (!info) return null;
  return path.join(root, "core", XRAY_VERSION, platformKey(platform, arch), info.binary);
}

/** Locate an explicit override or an already provisioned cached binary. */
export function findCore({ platform = process.platform, arch = process.arch, root = runtimeRoot(), env = process.env } = {}) {
  const override = env.DSH_VLESS_XRAY;
  if (override) {
    const resolved = path.resolve(override);
    if (!fs.existsSync(resolved)) throw new Error(`DSH_VLESS_XRAY points to a missing file: ${resolved}`);
    return { path: resolved, source: "env", version: XRAY_VERSION, platform: platformKey(platform, arch) };
  }
  const cached = coreCachePath({ platform, arch, root });
  if (cached && fs.existsSync(cached) && fs.statSync(cached).isFile() && fs.statSync(cached).size > 1_000_000) {
    return { path: cached, source: "cache", version: XRAY_VERSION, platform: platformKey(platform, arch) };
  }
  return null;
}

function crc32(buffer) {
  if (typeof zlib.crc32 === "function") return zlib.crc32(buffer) >>> 0;
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP reader for the official Xray release archives (stored/deflate, non-ZIP64). */
export function extractZipEntry(zip, entryName) {
  if (!Buffer.isBuffer(zip) || zip.length < 22) throw new Error("downloaded core archive is truncated");
  let eocd = -1;
  const floor = Math.max(0, zip.length - 65557);
  for (let i = zip.length - 22; i >= floor; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error("downloaded core archive is not a ZIP file");
  const totalEntries = zip.readUInt16LE(eocd + 10);
  const centralOffset = zip.readUInt32LE(eocd + 16);
  if (centralOffset === 0xffffffff || totalEntries === 0xffff) throw new Error("unsupported ZIP64 core archive");
  let offset = centralOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > zip.length || zip.readUInt32LE(offset) !== 0x02014b50) throw new Error("corrupt ZIP central directory");
    const flags = zip.readUInt16LE(offset + 8);
    const method = zip.readUInt16LE(offset + 10);
    const expectedCrc = zip.readUInt32LE(offset + 16);
    const compressedSize = zip.readUInt32LE(offset + 20);
    const uncompressedSize = zip.readUInt32LE(offset + 24);
    const nameLen = zip.readUInt16LE(offset + 28);
    const extraLen = zip.readUInt16LE(offset + 30);
    const commentLen = zip.readUInt16LE(offset + 32);
    const localOffset = zip.readUInt32LE(offset + 42);
    const name = zip.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;
    if (name !== entryName && !name.endsWith(`/${entryName}`)) continue;
    if (flags & 1) throw new Error("encrypted ZIP entries are not supported");
    if (localOffset + 30 > zip.length || zip.readUInt32LE(localOffset) !== 0x04034b50) throw new Error("corrupt ZIP local header");
    const localNameLen = zip.readUInt16LE(localOffset + 26);
    const localExtraLen = zip.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const end = start + compressedSize;
    if (end > zip.length) throw new Error("ZIP entry extends past the archive");
    if (uncompressedSize > 256 * 1024 * 1024) throw new Error("ZIP entry is unexpectedly large");
    const compressed = zip.subarray(start, end);
    let output;
    if (method === 0) output = Buffer.from(compressed);
    else if (method === 8) output = zlib.inflateRawSync(compressed, { maxOutputLength: 256 * 1024 * 1024 });
    else throw new Error(`unsupported ZIP compression method ${method}`);
    if (output.length !== uncompressedSize) throw new Error("ZIP entry size mismatch");
    if (crc32(output) !== expectedCrc) throw new Error("ZIP entry CRC mismatch");
    return output;
  }
  throw new Error(`core executable ${entryName} not found in the release archive`);
}

async function downloadVerified(url, expectedSha256, tempFile, { onProgress, timeoutMs }) {
  const signal = AbortSignal.timeout(timeoutMs);
  const response = await directFetch(url, {
    redirect: "follow",
    signal,
    headers: { "user-agent": "dsh-vless-proxy/0.1.0" },
  });
  if (!response.ok) {
    try { await response.body?.cancel(); } catch {}
    throw new Error(`HTTP ${response.status}`);
  }
  const total = Number(response.headers.get("content-length")) || 0;
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(tempFile, { mode: 0o600 });
  let received = 0;
  let lastReport = 0;
  try {
    for await (const chunk of response.body) {
      const buf = Buffer.from(chunk);
      hash.update(buf);
      received += buf.length;
      if (!out.write(buf)) {
        await new Promise((resolve, reject) => {
          const cleanup = () => { out.off("drain", onDrain); out.off("error", onError); };
          const onDrain = () => { cleanup(); resolve(); };
          const onError = (error) => { cleanup(); reject(error); };
          out.once("drain", onDrain);
          out.once("error", onError);
        });
      }
      const now = Date.now();
      if (onProgress && (now - lastReport > 120 || (total && received === total))) {
        lastReport = now;
        onProgress({ phase: "download", received, total, percent: total ? Math.min(100, Math.round((received / total) * 100)) : null });
      }
    }
    await new Promise((resolve, reject) => {
      const cleanup = () => { out.off("finish", onFinish); out.off("error", onError); };
      const onFinish = () => { cleanup(); resolve(); };
      const onError = (error) => { cleanup(); reject(error); };
      out.once("finish", onFinish);
      out.once("error", onError);
      out.end();
    });
  } catch (error) {
    out.destroy();
    try { await response.body?.cancel(); } catch {}
    throw error;
  }
  const digest = hash.digest("hex");
  if (digest !== expectedSha256) throw new Error(`SHA-256 mismatch (got ${digest.slice(0, 16)}…, expected ${expectedSha256.slice(0, 16)}…)`);
  return { received, digest };
}

/**
 * Ensure the pinned Xray binary is available, downloading it on demand.
 * @param {object} options
 * @param {string} options.mirror prefix such as https://gh-proxy.com/
 * @param {(progress: object) => void} [options.onProgress]
 */
export async function provisionCore({
  platform = process.platform,
  arch = process.arch,
  root = runtimeRoot(),
  env = process.env,
  mirror,
  onProgress = () => {},
  timeoutMs = 300_000,
  force = false,
} = {}) {
  if (!force) {
    const found = findCore({ platform, arch, root, env });
    if (found) return { ...found, provisioned: false };
  }
  const key = platformKey(platform, arch);
  const info = XRAY_ASSETS[key];
  if (!info) throw new Error(`automatic Xray provisioning is not available for ${key}; set DSH_VLESS_XRAY to a local Xray executable`);
  const official = `${XRAY_RELEASE}/${info.asset}`;
  const prefix = typeof mirror === "string" && mirror.trim() ? mirror.trim() : "https://gh-proxy.com/";
  const mirrorUrl = `${prefix.endsWith("/") ? prefix : `${prefix}/`}${official}`;
  const sources = [{ kind: "mirror", url: mirrorUrl }];
  if (mirrorUrl !== official) sources.push({ kind: "official", url: official });

  const dest = coreCachePath({ platform, arch, root });
  fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
  const stamp = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const zipFile = path.join(path.dirname(dest), `.core-${stamp}.zip.part`);
  const binTmp = path.join(path.dirname(dest), `.core-${stamp}.bin.part`);
  const failures = [];
  try {
    let downloaded = false;
    for (const source of sources) {
      try {
        onProgress({ phase: "download", source: source.kind, url: source.url, received: 0, total: 0, percent: 0 });
        await downloadVerified(source.url, info.sha256, zipFile, {
          timeoutMs,
          onProgress: (p) => onProgress({ ...p, source: source.kind, url: source.url }),
        });
        downloaded = true;
        break;
      } catch (error) {
        failures.push(`${source.kind}: ${String((error && error.message) || error)}`);
        try { fs.rmSync(zipFile, { force: true }); } catch {}
        // A mirror failure is expected on some networks; the official fallback
        // is attempted immediately. Do not retry a checksum mismatch silently.
      }
    }
    if (!downloaded) throw new Error(`Xray-core download failed (${failures.join("; ")})`);
    onProgress({ phase: "extract", source: "local", received: 0, total: 0, percent: 100 });
    const zip = fs.readFileSync(zipFile);
    const binary = extractZipEntry(zip, info.binary);
    fs.writeFileSync(binTmp, binary, { mode: 0o755 });
    try { fs.chmodSync(binTmp, 0o755); } catch {}
    fs.renameSync(binTmp, dest);
    onProgress({ phase: "ready", source: "local", received: binary.length, total: binary.length, percent: 100 });
    return { path: dest, source: "download", version: XRAY_VERSION, platform: key, bytes: binary.length };
  } finally {
    for (const file of [zipFile, binTmp]) {
      try { fs.rmSync(file, { force: true }); } catch {}
    }
  }
}
