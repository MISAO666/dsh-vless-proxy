import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractZipEntry, findCore, XRAY_VERSION } from "../lib/core.js";

// Build a tiny single-entry STORE archive. This exercises the parser without a
// 17 MB network download; the real release archive is validated by the manual
// provisioning run and by the live plugin activation.
function storedZip(name, data) {
  const nameBuf = Buffer.from(name, "utf8");
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = local.length + nameBuf.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBuf.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, nameBuf, data, central, nameBuf, end]);
}

test("ZIP extractor returns only the requested stored/deflated entry and verifies CRC", () => {
  const data = Buffer.from("MZ fake executable bytes");
  const zip = storedZip("release/xray.exe", data);
  assert.deepEqual(extractZipEntry(zip, "xray.exe"), data);
  assert.throws(() => extractZipEntry(zip, "missing.exe"), /not found/);
  const corrupt = Buffer.from(zip);
  corrupt[30 + "release/xray.exe".length] ^= 0xff;
  assert.throws(() => extractZipEntry(corrupt, "xray.exe"), /CRC mismatch/);
});

test("findCore honors DSH_VLESS_XRAY and reports missing env targets", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-vless-core-"));
  const binary = path.join(dir, "custom-xray.exe");
  fs.writeFileSync(binary, "x");
  try {
    const found = findCore({ env: { DSH_VLESS_XRAY: binary }, root: dir });
    assert.equal(found.source, "env");
    assert.equal(found.path, binary);
    assert.equal(found.version, XRAY_VERSION);
    assert.throws(() => findCore({ env: { DSH_VLESS_XRAY: path.join(dir, "missing.exe") }, root: dir }), /missing file/);
    assert.equal(findCore({ env: {}, root: dir }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
