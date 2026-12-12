/**
 * Which Join client a device needs, by platform. The MCP server itself only needs the API key: a
 * Join app is needed on a device only so that it can *receive* pushes (and show up as a target).
 * Nothing is installed automatically: apps come from stores and run under the user's account.
 */
import { existsSync, readFileSync } from "node:fs";
import type { StoredDevice } from "./store.js";

export type Platform = "android" | "windows" | "macos" | "linux-desktop" | "linux-headless" | "ios" | "other";

export type ClientAdvice = {
  platform: Platform;
  registered: boolean;            // this device is already in the Join device list
  needed: boolean;                // a client must be installed to receive pushes here
  install: { name: string; how: string; url: string }[];
  optional: { name: string; why: string; url: string }[];
  note: string;
};

const JOIN_HOME = "https://joaoapps.com/join/";
const PLAY_JOIN = "https://play.google.com/store/apps/details?id=com.joaomgcd.join";
const PLAY_TASKER = "https://play.google.com/store/apps/details?id=net.dinglisch.android.taskerm";
const JOIN_DESKTOP = "https://github.com/joaomgcd/JoinDesktop/releases";

export function detectPlatform(env = process.env, platform = process.platform): Platform {
  if (platform === "android" || env.TERMUX_VERSION || existsSync("/system/build.prop")) return "android";
  if (platform === "win32") return "windows";
  if (platform === "darwin") return "macos";
  if (platform === "linux") {
    if (env.DISPLAY || env.WAYLAND_DISPLAY || env.XDG_CURRENT_DESKTOP) return "linux-desktop";
    return "linux-headless";
  }
  return "other";
}

function isProotOnAndroid(): boolean {
  try { return /PRoot|android/i.test(readFileSync("/proc/version", "utf8")) && existsSync("/system"); } catch { return false; }
}

export function adviseClients(current: StoredDevice | undefined, devices: StoredDevice[], platform = detectPlatform()): ClientAdvice {
  const registered = !!current;
  const hasPhone = devices.some(d => d.capabilities.includes("call"));
  const optional: ClientAdvice["optional"] = [];
  let install: ClientAdvice["install"] = [];
  let note = "";

  switch (platform) {
    case "android":
      install = [{ name: "Join (Android app)", how: "Google Play; sign in with the same Google account as your other devices", url: PLAY_JOIN }];
      optional.push({ name: "Tasker", why: "for join_tasker_command and custom automations", url: PLAY_TASKER });
      note = isProotOnAndroid() ? "Running in Termux/PRoot: the Join app on this phone is the device; the server here only needs the key." : "";
      break;
    case "windows": case "macos": case "linux-desktop":
      install = [{ name: "Join Desktop", how: "installer from the releases page, then sign in", url: JOIN_DESKTOP },
                 { name: "Join browser extension", how: "alternative: Chrome/Edge/Firefox extension, linked from the Join home page", url: JOIN_HOME }];
      note = "Either one is enough. Desktops receive notifications, links, clipboard and files; they cannot speak, call or send SMS.";
      break;
    case "linux-headless":
      note = "Headless machine: no Join client needed. The server sends pushes with the API key; targets are your other devices.";
      break;
    case "ios":
      install = [{ name: "Join web app", how: "open the Join site in Safari and add it to the home screen", url: "https://joinjoaomgcd.appspot.com" }];
      note = "iOS support in Join is limited to notifications, links and clipboard.";
      break;
    default:
      note = "Unknown platform: the server works with the API key; install a Join client only if this device should receive pushes.";
  }
  if (!hasPhone) optional.push({ name: "Join on an Android phone", why: "speech, calls and SMS need an Android phone in your Join account", url: PLAY_JOIN });

  return { platform, registered, needed: !registered && install.length > 0, install: registered ? [] : install, optional, note };
}

export function formatAdvice(a: ClientAdvice): string {
  const lines = [`Platform: ${a.platform}. This device is ${a.registered ? "registered in Join" : "not in your Join device list"}.`];
  if (a.install.length) {
    lines.push("To receive pushes on this device, install one of:");
    for (const i of a.install) lines.push(`  - ${i.name}: ${i.how} (${i.url})`);
  } else if (!a.registered && !a.note) lines.push("No Join client is needed here.");
  for (const o of a.optional) lines.push(`Optional: ${o.name}, ${o.why} (${o.url})`);
  if (a.note) lines.push(a.note);
  return lines.join("\n");
}
