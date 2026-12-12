/** Join API client, device types/capabilities, and target resolution (default: the device you are on). */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { hostname } from "node:os";
import { apiKey, loadInventory, saveInventory, type DeviceInventory, type StoredDevice } from "./store.js";

export const BASE_URL = (process.env.JOIN_BASE_URL ?? "https://joinjoaomgcd.appspot.com/_ah/api").replace(/\/+$/, "");

export type Capability =
  | "notify" | "url" | "clipboard" | "file" | "say" | "call" | "sms" | "find"
  | "tasker" | "volume" | "app" | "wallpaper";

const TYPES: Record<number, string> = {
  1: "android_phone", 2: "android_tablet", 3: "chrome", 4: "windows_10", 5: "tasker", 6: "firefox",
  7: "group", 8: "android_tv", 9: "google_assistant", 10: "ios_phone", 11: "ios_tablet",
  12: "ifttt", 13: "ip", 14: "mqtt", 15: "node_red"
};
export const typeName = (t: number) => TYPES[t] ?? `type_${t}`;

const ANDROID: Capability[] = ["notify", "url", "clipboard", "file", "say", "find", "tasker", "volume", "app", "wallpaper"];
const CAPS: Record<string, Capability[]> = {
  android_phone: [...ANDROID, "call", "sms"],
  android_tablet: ANDROID,
  android_tv: ["notify", "url", "clipboard", "say", "app", "tasker"],
  chrome: ["notify", "url", "clipboard", "file"],
  firefox: ["notify", "url", "clipboard", "file"],
  windows_10: ["notify", "url", "clipboard", "file", "tasker"],
  ios_phone: ["notify", "url", "clipboard"],
  ios_tablet: ["notify", "url", "clipboard"],
  group: ["notify", "url", "clipboard", "say", "tasker"],
  tasker: ["tasker"], ifttt: ["tasker"], ip: ["tasker"], mqtt: ["tasker"], node_red: ["tasker"],
  google_assistant: ["say"]
};
export const capabilitiesOf = (type: string): Capability[] => CAPS[type] ?? ["notify"];

type RawDevice = {
  deviceId: string; deviceName: string; deviceType: number; model?: string; apiLevel?: number; hasTasker?: boolean;
};

function requireKey(): string {
  const k = apiKey();
  if (!k) throw new Error("Join is not set up. Run `npx -y mcp-server-join setup` in a terminal (it asks for your Join API key once), or set JOIN_API_KEY.");
  return k;
}

async function call(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<any> {
  const url = new URL(`${BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const t = AbortSignal.timeout(20_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: signal ? AbortSignal.any([signal, t]) : t });
  } catch (e) {
    if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError"))
      throw new Error("Join did not answer within 20 s. Check the internet connection and retry.");
    throw new Error(`Cannot reach Join: ${(e as Error).message}`);
  }
  if (!res.ok) throw new Error(`Join returned HTTP ${res.status}.`);
  const data = await res.json() as { success?: boolean; userAuthError?: boolean; errorMessage?: string };
  if (data.userAuthError) throw new Error("Join rejected the API key. Run `mcp-server-join setup` again with the key from joinjoaomgcd.appspot.com → Join API.");
  if (data.success === false) throw new Error(`Join error: ${data.errorMessage ?? "unknown"}`);
  return data;
}

export async function fetchDevices(key?: string, signal?: AbortSignal): Promise<StoredDevice[]> {
  const data = await call("/registration/v1/listDevices", { apikey: key ?? requireKey() }, signal);
  return ((data.records ?? []) as RawDevice[]).map(r => {
    const type = typeName(r.deviceType);
    return {
      id: r.deviceId, name: r.deviceName, type, model: r.model || undefined,
      apiLevel: r.apiLevel || undefined, hasTasker: r.hasTasker, capabilities: capabilitiesOf(type)
    };
  });
}

// ---------------- the device you are on ----------------

function androidModel(): string | undefined {
  for (const bin of ["/system/bin/getprop", "getprop"]) {
    try {
      if (bin.startsWith("/") && !existsSync(bin)) continue;
      const m = execFileSync(bin, ["ro.product.model"], { encoding: "utf8", timeout: 3000 }).trim();
      if (m) return m;
    } catch { /* not Android */ }
  }
  return undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Best guess of the Join device this process runs on: Android model, else hostname. */
export function detectCurrent(devices: StoredDevice[]): { device?: StoredDevice; how: string } {
  const model = androidModel();
  if (model) {
    const hits = devices.filter(d => d.model && norm(d.model) === norm(model) || norm(d.name) === norm(model));
    if (hits.length === 1) return { device: hits[0], how: `Android model "${model}"` };
    if (hits.length > 1) return { how: `Android model "${model}" matches ${hits.length} devices; pick one with join_set_default_device` };
  }
  const host = norm(hostname());
  if (host) {
    const hits = devices.filter(d => norm(d.name).includes(host) || host.includes(norm(d.name)) && norm(d.name).length >= 3);
    if (hits.length === 1) return { device: hits[0], how: `hostname "${hostname()}"` };
  }
  return { how: model ? `no Join device with model "${model}"` : `no Join device named like host "${hostname()}"` };
}

export async function refreshInventory(signal?: AbortSignal, key?: string): Promise<DeviceInventory> {
  const devices = await fetchDevices(key, signal);
  const prev = loadInventory();
  const keep = (id?: string) => (id && devices.some(d => d.id === id) ? id : undefined);
  const inv: DeviceInventory = {
    updatedAt: new Date().toISOString(),
    currentDeviceId: keep(prev?.currentDeviceId) ?? detectCurrent(devices).device?.id,
    defaultPhoneId: keep(prev?.defaultPhoneId) ?? devices.find(d => d.type === "android_phone")?.id,
    devices
  };
  saveInventory(inv);
  return inv;
}

export async function inventory(signal?: AbortSignal): Promise<DeviceInventory> {
  return loadInventory() ?? refreshInventory(signal);
}

/** Resolve `device` (ID, name or part of it, comma list, or group.x). Omitted → device you are on, falling back to the default phone for actions it cannot do. */
export async function resolveTarget(device: string | undefined, need: Capability, signal?: AbortSignal)
  : Promise<{ params: Record<string, string>; label: string }> {
  const d = device?.trim();
  if (d) {
    if (/^group\./.test(d)) return { params: { deviceId: d }, label: d };
    if (d.includes(",")) return { params: { deviceIds: d }, label: d };
    if (/^[0-9a-f]{32}$/i.test(d)) {
      const inv = loadInventory();
      return { params: { deviceId: d }, label: inv?.devices.find(x => x.id === d)?.name ?? d };
    }
    const inv = await inventory(signal);
    const hits = inv.devices.filter(x => x.name.toLowerCase() === d.toLowerCase());
    const partial = hits.length ? hits : inv.devices.filter(x => x.name.toLowerCase().includes(d.toLowerCase()));
    if (partial.length === 1) return { params: { deviceId: partial[0].id }, label: partial[0].name };
    if (partial.length > 1) throw new Error(`"${d}" matches ${partial.map(x => x.name).join(", ")}. Use a full name or the ID.`);
    throw new Error(`No Join device matches "${d}". join_devices lists them (refresh=true after adding a device).`);
  }
  const inv = await inventory(signal);
  const envDefault = process.env.JOIN_DEFAULT_DEVICE?.trim();
  if (envDefault) return resolveTarget(envDefault, need, signal);
  const byId = (id?: string) => inv.devices.find(x => x.id === id);
  const current = byId(inv.currentDeviceId) ?? detectCurrent(inv.devices).device;
  if (current?.capabilities.includes(need)) return { params: { deviceId: current.id }, label: `${current.name} (this device)` };
  const phone = byId(inv.defaultPhoneId);
  if (phone?.capabilities.includes(need)) {
    return { params: { deviceId: phone.id }, label: current ? `${phone.name} (default phone; ${current.name} cannot ${need})` : `${phone.name} (default phone)` };
  }
  throw new Error(`No default device can "${need}". Pass \`device\`, or set one with join_set_default_device. Devices: ${inv.devices.map(x => x.name).join(", ") || "none"}.`);
}

export async function push(params: Record<string, string | number | boolean | undefined>, device: string | undefined,
  need: Capability, signal?: AbortSignal): Promise<string> {
  const target = await resolveTarget(device, need, signal);
  const q: Record<string, string> = { apikey: requireKey(), ...target.params };
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q[k] = String(v);
  await call("/messaging/v1/sendPush", q, signal);
  return target.label;
}
