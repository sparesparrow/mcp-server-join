#!/usr/bin/env node
/**
 * mcp-server-join – MCP server for Join (joaoapps).
 *   mcp-server-join            MCP over stdio
 *   mcp-server-join setup      one-time setup: API key → secrets.json, devices → devices.json
 *   mcp-server-join devices    print the device inventory (refreshes it)
 *   mcp-server-join doctor     platform, whether this device is in Join, which Join client to install
 */
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { refreshInventory } from "./join.js";
import { adviseClients, formatAdvice } from "./clients.js";
import { setup } from "./setup.js";
import { registerTools } from "./tools.js";

export const VERSION = "0.1.0";
const [cmd, ...rest] = process.argv.slice(2);

function createServer(): McpServer {
  const server = new McpServer({ name: "mcp-server-join", version: VERSION }, {
    instructions:
      "Join pushes to the user's own devices (phones, tablets, browsers, PCs). `device` is optional everywhere: omitted, it targets " +
      "the device the user is on, or their default phone for actions that device cannot do (say, call, sms, find). " +
      "Call join_devices first to see devices and capabilities. Calls and SMS go out from the user's own number: " +
      "confirm the recipient and text with the user before join_call or join_sms. If a tool says Join is not set up, " +
      "tell the user to run `npx -y mcp-server-join setup` in a terminal; never ask for the API key in chat."
  });
  registerTools(server);
  return server;
}

if (cmd === "setup") {
  setup(rest).catch(e => { console.error(`setup failed: ${(e as Error).message}`); process.exit(1); });
} else if (cmd === "devices") {
  refreshInventory().then(inv => {
    for (const d of inv.devices) {
      const tags = [d.id === inv.currentDeviceId && "current", d.id === inv.defaultPhoneId && "default phone"].filter(Boolean);
      console.log(`${d.name}\t${d.type}\t${d.id}\t${d.capabilities.join(",")}${tags.length ? `\t(${tags.join(", ")})` : ""}`);
    }
  }).catch(e => { console.error((e as Error).message); process.exit(1); });
} else if (cmd === "doctor") {
  refreshInventory().then(inv => {
    const cur = inv.devices.find(d => d.id === inv.currentDeviceId);
    console.log(`Join key: OK, ${inv.devices.length} device(s). Current: ${cur?.name ?? "not detected"}.`);
    console.log(formatAdvice(adviseClients(cur, inv.devices)));
  }).catch(e => { console.error((e as Error).message); console.log(formatAdvice(adviseClients(undefined, []))); process.exit(1); });
} else if (cmd === "--version" || cmd === "-v") {
  console.log(VERSION);
} else if (cmd && cmd !== "serve") {
  console.error("usage: mcp-server-join [serve | setup [--api-key-stdin] [--current X] [--phone X] [--yes] | devices | doctor | --version]");
  process.exit(2);
} else {
  serveStdio(createServer);
  console.error("mcp-server-join running on stdio");
}
