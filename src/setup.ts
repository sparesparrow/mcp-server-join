/**
 * `mcp-server-join setup` – one-time interactive setup.
 *   1. asks for the Join API key (hidden input; or --api-key-stdin for scripts), validates it with Join
 *   2. writes secrets.json (0600) and devices.json (inventory + capabilities)
 *   3. works out which device you are on and a default phone, asks only if it cannot tell
 * Flags: --api-key-stdin  --current <name|id>  --phone <name|id>  --yes (no questions)
 */
import { createInterface } from "node:readline";
import { detectCurrent, fetchDevices } from "./join.js";
import { adviseClients, formatAdvice } from "./clients.js";
import { DEVICES_PATH, SECRETS_PATH, apiKey, saveApiKey, saveInventory, type StoredDevice } from "./store.js";

const err = (s: string) => process.stderr.write(s + "\n");

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) return reject(new Error("No terminal for the key prompt. Pipe it instead: echo KEY | mcp-server-join setup --api-key-stdin"));
    process.stderr.write(prompt);
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding("utf8");
    let buf = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); process.stderr.write("\n"); return resolve(buf.trim()); }
        if (c === "\u0003") { stdin.setRawMode(false); process.stderr.write("\n"); process.exit(130); }
        if (c === "\u007f" || c === "\b") buf = buf.slice(0, -1); else buf += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function readAllStdin(): Promise<string> {
  let s = ""; for await (const chunk of process.stdin) s += chunk; return s.trim();
}

async function ask(q: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise(r => rl.question(q, a => { rl.close(); r(a.trim()); }));
}

function pick(devices: StoredDevice[], v: string | undefined): StoredDevice | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (Number.isInteger(n) && n >= 1 && n <= devices.length) return devices[n - 1];
  return devices.find(d => d.id === v) ?? devices.find(d => d.name.toLowerCase() === v.toLowerCase())
    ?? devices.filter(d => d.name.toLowerCase().includes(v.toLowerCase())).at(0);
}

export async function setup(argv: string[]) {
  const flag = (f: string) => argv.includes(f);
  const opt = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
  const yes = flag("--yes") || !process.stdin.isTTY;

  let key: string | undefined;
  if (flag("--api-key-stdin")) key = await readAllStdin();
  else if (apiKey() && yes) key = apiKey();
  else {
    err("Join API key: open https://joinjoaomgcd.appspot.com, pick a device, click 'Join API', then 'Show'.");
    if (apiKey()) err("(Enter keeps the key that is already saved.)");
    key = (await readHidden("API key: ")) || apiKey();
  }
  if (!key || !/^[0-9a-f]{20,64}$/i.test(key)) throw new Error("That does not look like a Join API key (32 hex characters).");

  err("Checking the key with Join…");
  const devices = await fetchDevices(key);
  saveApiKey(key);
  err(`Saved the key to ${SECRETS_PATH} (readable by you only).`);

  err(`\n${devices.length} device(s):`);
  devices.forEach((d, i) => err(`  ${i + 1}. ${d.name}  [${d.type}${d.model ? `, ${d.model}` : ""}]  ${d.capabilities.join(" ")}`));

  const auto = detectCurrent(devices);
  let current = pick(devices, opt("--current")) ?? auto.device;
  err(`\nThis device: ${current ? `${current.name} (by ${auto.device === current ? auto.how : "--current"})` : `not detected (${auto.how})`}`);
  if (!yes && !opt("--current")) {
    const a = await ask(`Which device are you on? number/name, Enter = ${current ? "keep" : "none"}: `);
    if (a) current = pick(devices, a) ?? current;
  }

  const phones = devices.filter(d => d.capabilities.includes("call"));
  let phone = pick(devices, opt("--phone")) ?? (current?.capabilities.includes("call") ? current : phones[0]);
  if (!yes && !opt("--phone") && phones.length > 1) {
    const a = await ask(`Default phone for speech, calls and SMS? number/name, Enter = ${phone?.name ?? "none"}: `);
    if (a) phone = pick(devices, a) ?? phone;
  }

  saveInventory({ updatedAt: new Date().toISOString(), currentDeviceId: current?.id, defaultPhoneId: phone?.id, devices });
  err(`Saved ${devices.length} device(s) to ${DEVICES_PATH}. Current: ${current?.name ?? "none"}, default phone: ${phone?.name ?? "none"}.`);
  err("\n" + formatAdvice(adviseClients(current, devices)));
  err("\nDone. Claude Code: claude mcp add join -- npx -y mcp-server-join");
}
