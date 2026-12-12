/**
 * Self-check of the built server against a local mock of the Join API. No real device is contacted.
 * Covers: setup (key via stdin, files + modes), device inventory and capabilities, default-device
 * routing (current device vs. default phone), explicit device names, errors.
 * Run: npm run build && npm run smoke
 */
import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const KEY = "0123456789abcdef0123456789abcdef";
const PHONE = "a".repeat(32), LAPTOP = "b".repeat(32), TABLET = "c".repeat(32);
const pushes: Record<string, string>[] = [];
const mock = createServer((req, res) => {
  const u = new URL(req.url ?? "/", "http://x");
  res.setHeader("Content-Type", "application/json");
  if (u.searchParams.get("apikey") !== KEY) return res.end(JSON.stringify({ success: false, userAuthError: true }));
  if (u.pathname.endsWith("/listDevices")) return res.end(JSON.stringify({ success: true, records: [
    { deviceId: PHONE, deviceName: "Smoke Phone", deviceType: 1, model: "SmokePhone X", apiLevel: 35, hasTasker: true },
    { deviceId: LAPTOP, deviceName: "smoke-laptop", deviceType: 3 },
    { deviceId: TABLET, deviceName: "Smoke Tablet", deviceType: 2, model: "SmokeTab" }
  ] }));
  if (u.pathname.endsWith("/sendPush")) { pushes.push(Object.fromEntries(u.searchParams)); return res.end(JSON.stringify({ success: true })); }
  res.statusCode = 404; res.end("{}");
});
await new Promise<void>(r => mock.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(mock.address() as { port: number }).port}/_ah/api`;
const home = mkdtempSync(join(tmpdir(), "join-mcp-"));
const env = { ...getDefaultEnvironment(), JOIN_BASE_URL: base, JOIN_MCP_HOME: home, PATH: process.env.PATH ?? "" };

function run(args: string[], input: string): Promise<{ status: number | null; stderr: string }> {
  return new Promise(res => {
    const c = spawn("node", ["dist/index.js", ...args], { env });
    let stderr = ""; c.stderr.on("data", d => (stderr += d)); c.stdout.on("data", () => {});
    c.on("close", status => res({ status, stderr }));
    c.stdin.end(input);
  });
}
// --- setup ---
const bad = await run(["setup", "--api-key-stdin", "--yes"], "f".repeat(32));
assert.match(bad.stderr, /rejected the API key/);
assert.notEqual(bad.status, 0, "setup must fail with a wrong key");
const ok = await run(["setup", "--api-key-stdin", "--yes", "--current", "smoke-laptop"], KEY + "\n");
assert.equal(ok.status, 0, ok.stderr);
assert.equal(statSync(join(home, "secrets.json")).mode & 0o777, 0o600);
assert.equal(JSON.parse(readFileSync(join(home, "secrets.json"), "utf8")).apiKey, KEY);
const inv = JSON.parse(readFileSync(join(home, "devices.json"), "utf8"));
assert.equal(inv.currentDeviceId, LAPTOP);
assert.equal(inv.defaultPhoneId, PHONE);
assert.ok(inv.devices.find((d: any) => d.id === PHONE).capabilities.includes("sms"));
assert.ok(!inv.devices.find((d: any) => d.id === LAPTOP).capabilities.includes("call"));
assert.ok(!ok.stderr.includes(KEY), "setup must not print the key");
console.log("setup OK");

// --- MCP ---
const client = new Client({ name: "smoke", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["dist/index.js"], env }));
const tools = (await client.listTools()).tools.map(t => t.name).sort();
console.log(`${tools.length} tools: ${tools.join(", ")}`);
for (const t of ["join_devices", "join_notify", "join_say", "join_call", "join_sms", "join_set_default_device", "join_push_raw"]) assert.ok(tools.includes(t), t);
const textOf = (r: any) => (r.content as { text: string }[]).map(c => c.text).join("\n");

const dev = await client.callTool({ name: "join_devices", arguments: {} });
assert.match(textOf(dev), /smoke-laptop.*← current/);
assert.match(textOf(dev), /Smoke Phone.*← default phone/);

// No device: notify goes to the current device (laptop can notify)
let r = await client.callTool({ name: "join_notify", arguments: { text: "hi" } });
assert.match(textOf(r), /smoke-laptop \(this device\)/);
assert.equal(pushes.at(-1)!.deviceId, LAPTOP);
// No device: say falls back to the default phone (laptop cannot speak)
r = await client.callTool({ name: "join_say", arguments: { text: "ahoj", language: "cs" } });
assert.match(textOf(r), /Smoke Phone \(default phone; smoke-laptop cannot say\)/);
assert.deepEqual([pushes.at(-1)!.deviceId, pushes.at(-1)!.say, pushes.at(-1)!.language], [PHONE, "ahoj", "cs"]);
// Explicit partial name
r = await client.callTool({ name: "join_open_url", arguments: { url: "https://example.com/", device: "tablet" } });
assert.equal(pushes.at(-1)!.deviceId, TABLET);
// SMS number normalised
r = await client.callTool({ name: "join_sms", arguments: { number: "+420 725 173 088", text: "test" } });
assert.deepEqual([pushes.at(-1)!.smsnumber, pushes.at(-1)!.deviceId], ["+420725173088", PHONE]);
// Ambiguous name is an error, not a guess
r = await client.callTool({ name: "join_notify", arguments: { text: "x", device: "smoke" } });
assert.ok(r.isError && /matches/.test(textOf(r)));
// Change the current device
await client.callTool({ name: "join_set_default_device", arguments: { current: "Smoke Tablet" } });
r = await client.callTool({ name: "join_say", arguments: { text: "x" } });
assert.equal(pushes.at(-1)!.deviceId, TABLET, "tablet can speak, so it is used directly");
// Raw push rejects device fields
r = await client.callTool({ name: "join_push_raw", arguments: { params: { deviceId: PHONE } } });
assert.ok(r.isError);
assert.ok(pushes.every(p => p.apikey === KEY));
console.log("tools OK");

await client.close();
mock.close();
console.log("Smoke test passed");
