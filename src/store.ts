/**
 * Local state written by `mcp-server-join setup`:
 *   $JOIN_MCP_HOME (default ~/.config/join-mcp)/secrets.json  – { apiKey }            mode 0600
 *   $JOIN_MCP_HOME/devices.json                               – device inventory      mode 0600
 * JOIN_API_KEY in the environment overrides secrets.json (useful for Docker and CI).
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Capability } from "./join.js";

export const HOME = process.env.JOIN_MCP_HOME
  ?? join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "join-mcp");
export const SECRETS_PATH = join(HOME, "secrets.json");
export const DEVICES_PATH = join(HOME, "devices.json");

export type StoredDevice = {
  id: string;
  name: string;
  type: string;
  model?: string;
  apiLevel?: number;
  hasTasker?: boolean;
  capabilities: Capability[];
};

export type DeviceInventory = {
  updatedAt: string;
  /** The device this server runs on / the user works on, when known. */
  currentDeviceId?: string;
  /** Fallback for phone-only actions (say, call, sms, find) when the current device cannot do them. */
  defaultPhoneId?: string;
  devices: StoredDevice[];
};

function readJson<T>(path: string): T | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (e) {
    throw new Error(`${path} is not valid JSON (${(e as Error).message}). Fix it or run \`mcp-server-join setup\` again.`);
  }
}

function writePrivate(path: string, data: unknown) {
  mkdirSync(HOME, { recursive: true, mode: 0o700 });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, path);
}

export function apiKey(): string | undefined {
  const env = process.env.JOIN_API_KEY?.trim();
  if (env) return env;
  return readJson<{ apiKey?: string }>(SECRETS_PATH)?.apiKey?.trim() || undefined;
}

export const saveApiKey = (key: string) => writePrivate(SECRETS_PATH, { apiKey: key });
export const loadInventory = () => readJson<DeviceInventory>(DEVICES_PATH);
export const saveInventory = (inv: DeviceInventory) => writePrivate(DEVICES_PATH, inv);
