import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { push, refreshInventory, inventory, resolveTarget, type Capability } from "./join.js";
import { adviseClients, formatAdvice } from "./clients.js";
import { loadInventory, saveInventory } from "./store.js";

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const device = z.string().optional().describe(
  "Optional target: device name (partial OK), Join device ID, comma-separated IDs, or 'group.android' etc. " +
  "Omit to use the device the user is on (or their default phone for say/call/sms/find)."
);
const phone = z.string().regex(/^\+?[0-9 ()./-]{3,25}$/, "Digits, optionally with + and spaces, e.g. '+420 725 173 088'");
const W = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
const R = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

type Def = { name: string; title: string; description: string; need: Capability; shape: z.ZodRawShape;
  map: (a: any) => Record<string, string | number | boolean | undefined>; done: (a: any) => string };

const PUSH_TOOLS: Def[] = [
  { name: "join_notify", title: "Send a notification", need: "notify",
    description: "Show a notification on a device. Optional url opens when tapped.",
    shape: { text: z.string().min(1).max(4000), title: z.string().max(200).optional(), url: z.url().optional(), icon: z.url().optional() },
    map: a => ({ text: a.text, title: a.title, url: a.url, icon: a.icon }), done: () => "Notification sent" },
  { name: "join_open_url", title: "Open a link", need: "url",
    description: "Open a URL on a device (browser or the app that handles it).",
    shape: { url: z.url() }, map: a => ({ url: a.url }), done: a => `Opening ${a.url}` },
  { name: "join_clipboard", title: "Set clipboard", need: "clipboard",
    description: "Put text on a device's clipboard.",
    shape: { text: z.string().min(1).max(10000) }, map: a => ({ clipboard: a.text }), done: () => "Clipboard set" },
  { name: "join_send_file", title: "Send a file", need: "file",
    description: "Send a file by public URL; the device downloads it.",
    shape: { file_url: z.url() }, map: a => ({ file: a.file_url }), done: () => "File sent" },
  { name: "join_say", title: "Speak text aloud", need: "say",
    description: "Make a device speak text with its text-to-speech engine.",
    shape: { text: z.string().min(1).max(4000), language: z.string().min(2).max(10).optional().describe("e.g. 'en', 'cs'") },
    map: a => ({ say: a.text, language: a.language }), done: () => "Speech sent" },
  { name: "join_call", title: "Place a phone call", need: "call",
    description: "Dial a number from an Android phone (Join needs the phone permission). Confirm the number with the user first.",
    shape: { number: phone }, map: a => ({ callnumber: a.number.replace(/[^\d+]/g, "") }), done: a => `Dialing ${a.number}` },
  { name: "join_sms", title: "Send an SMS", need: "sms",
    description: "Send an SMS from an Android phone. Confirm recipient and exact text with the user first.",
    shape: { number: phone, text: z.string().min(1).max(1600) },
    map: a => ({ smsnumber: a.number.replace(/[^\d+]/g, ""), smstext: a.text }), done: a => `SMS to ${a.number} sent` },
  { name: "join_find_device", title: "Ring device (find my phone)", need: "find",
    description: "Make an Android device ring loudly so it can be found.",
    shape: {}, map: () => ({ find: true }), done: () => "Ringing" },
  { name: "join_tasker_command", title: "Send a Tasker command", need: "tasker",
    description: "Send a text command that a Tasker/AutoApps profile on the device reacts to (e.g. 'lights=:=off').",
    shape: { command: z.string().min(1).max(4000) }, map: a => ({ text: a.command }), done: a => `Command "${a.command}" sent` },
  { name: "join_set_volume", title: "Set volume", need: "volume",
    description: "Set media, ring and/or alarm volume on an Android device (0-15 on most phones).",
    shape: { media: z.number().int().min(0).max(30).optional(), ring: z.number().int().min(0).max(30).optional(), alarm: z.number().int().min(0).max(30).optional() },
    map: a => ({ mediaVolume: a.media, ringVolume: a.ring, alarmVolume: a.alarm }), done: () => "Volume set" },
  { name: "join_open_app", title: "Open an app", need: "app",
    description: "Open an app on an Android device by name or package.",
    shape: { app: z.string().optional().describe("App name, e.g. 'Spotify'"), package: z.string().optional().describe("e.g. 'com.spotify.music'") },
    map: a => ({ app: a.app, appPackage: a.package }), done: a => `Opening ${a.app ?? a.package}` },
  { name: "join_set_wallpaper", title: "Set wallpaper", need: "wallpaper",
    description: "Set the wallpaper of an Android device from an image URL.",
    shape: { image_url: z.url() }, map: a => ({ wallpaper: a.image_url }), done: () => "Wallpaper set" }
];

export function registerTools(server: McpServer) {
  server.registerTool("join_devices", {
    title: "List Join devices and capabilities",
    description: "List the user's Join devices with type, capabilities, and which one is the current device and the default phone. refresh=true re-reads the list from Join.",
    inputSchema: z.strictObject({ refresh: z.boolean().default(false) }),
    annotations: R
  }, async ({ refresh }, ctx) => {
    const inv = refresh ? await refreshInventory(ctx.mcpReq.signal) : await inventory(ctx.mcpReq.signal);
    const rows = inv.devices.map(d => ({
      ...d, current: d.id === inv.currentDeviceId, default_phone: d.id === inv.defaultPhoneId
    }));
    const advice = adviseClients(inv.devices.find(d => d.id === inv.currentDeviceId), inv.devices);
    const md = rows.map(d => `- **${d.name}** (${d.type}${d.model ? `, ${d.model}` : ""})${d.current ? " ← current" : ""}${d.default_phone ? " ← default phone" : ""}\n  id \`${d.id}\` · ${d.capabilities.join(", ")}`).join("\n");
    return {
      content: [{ type: "text" as const, text: (md || "No devices. Install Join and sign in with the same Google account.") + `\n\nUpdated ${inv.updatedAt}.\n\n${formatAdvice(advice)}` }],
      structuredContent: { updatedAt: inv.updatedAt, devices: rows, clients: advice }
    };
  });

  server.registerTool("join_set_default_device", {
    title: "Set current device / default phone",
    description: "Remember which device the user is on (default target) and/or which phone handles say/call/sms when the current device cannot.",
    inputSchema: z.strictObject({ current: z.string().optional(), phone: z.string().optional() }),
    annotations: { ...W, idempotentHint: true, openWorldHint: false }
  }, async ({ current, phone: ph }, ctx) => {
    await inventory(ctx.mcpReq.signal);
    const inv = loadInventory()!;
    const id = async (v: string) => (await resolveTarget(v, "notify", ctx.mcpReq.signal)).params.deviceId;
    if (current) inv.currentDeviceId = await id(current);
    if (ph) inv.defaultPhoneId = await id(ph);
    saveInventory(inv);
    const name = (x?: string) => inv.devices.find(d => d.id === x)?.name ?? "none";
    return text(`Current device: ${name(inv.currentDeviceId)}. Default phone: ${name(inv.defaultPhoneId)}.`);
  });

  for (const t of PUSH_TOOLS) {
    server.registerTool(t.name, {
      title: t.title, description: t.description,
      inputSchema: z.strictObject({ ...t.shape, device }),
      annotations: t.need === "call" || t.need === "sms" ? { ...W, destructiveHint: true } : W
    }, async (args: any, ctx) => {
      if (t.name === "join_open_app" && !args.app && !args.package) throw new Error("Give app or package.");
      if (t.name === "join_set_volume" && [args.media, args.ring, args.alarm].every(v => v === undefined)) throw new Error("Give media, ring or alarm.");
      const label = await push(t.map(args), args.device, t.need, ctx.mcpReq.signal);
      return text(`${t.done(args)} → ${label}.`);
    });
  }

  server.registerTool("join_push_raw", {
    title: "Raw Join push",
    description: "Send any Join sendPush parameters (see Join API docs), for features without a dedicated tool. apikey and device fields are added for you.",
    inputSchema: z.strictObject({ params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])), device }),
    annotations: W
  }, async ({ params, device: dev }, ctx) => {
    const bad = Object.keys(params).filter(k => /^(apikey|deviceId|deviceIds|deviceNames)$/i.test(k));
    if (bad.length) throw new Error(`Do not pass ${bad.join(", ")}; use \`device\`.`);
    const label = await push(params, dev, "notify", ctx.mcpReq.signal);
    return text(`Push sent → ${label}.`);
  });
}
