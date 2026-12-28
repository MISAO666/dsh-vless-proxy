// Development-only: run a loopback VLESS test server for live GUI verification.
// Not part of the npm package. The URI is written under .runtime/ for the agent
// to paste into the installed settings page; stop this process afterwards.
import fs from "node:fs";
import path from "node:path";
import { findCore } from "../lib/core.js";
import { startTestVlessServer } from "../tests/helpers.mjs";

const corePath = findCore()?.path;
if (!corePath) throw new Error("provision the plugin core first");
const dir = path.resolve(".runtime", "live-server");
fs.mkdirSync(dir, { recursive: true });
const server = await startTestVlessServer({
  corePath,
  uuid: "11111111-1111-4111-8111-111111111111",
  security: "plain",
  tempDir: dir,
});
const infoFile = path.resolve(".runtime", "live-server.json");
fs.writeFileSync(infoFile, JSON.stringify({ uri: server.uri, port: server.port, pid: process.pid }), { encoding: "utf8", mode: 0o600 });
console.log(`LIVE_VLESS_READY port=${server.port}`);
let offset = 0;
const timer = setInterval(() => {
  const output = server.output();
  if (output.length > offset) {
    process.stdout.write(output.slice(offset));
    offset = output.length;
  }
}, 120);
async function shutdown() {
  clearInterval(timer);
  await server.stop().catch(() => {});
  try { fs.rmSync(infoFile, { force: true }); } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
