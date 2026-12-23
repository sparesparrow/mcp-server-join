---
name: join
description: Use when the user wants to reach their own devices through Join (joaoapps) - send a notification, link, file or clipboard text to a phone, tablet, browser or PC, make a phone speak, ring, place a call or send an SMS, send a Tasker command, or set up / troubleshoot the Join MCP server (API key, devices, which device is "this one").
---

# Join

The `join` MCP server (`join_*` tools, package `mcp-server-join`) pushes to the user's own Join devices.

If there are no `join_*` tools, send with the `join-web` skill, which needs no server. To add the server instead, the user runs:

```
claude mcp add join -- npx -y mcp-server-join
```

The server runs where Claude Code runs (the user's computer or a cloud session), not in claude.ai chat.

## Setup (once)

The API key never goes through chat.

The `join@sparesparrow-join` plugin asks for the key when it is installed. If it is installed but there are no
`join_*` tools, the key is probably missing: the user enters it with `/plugin configure join@sparesparrow-join`.

In a cloud session, never ask the user to run commands: send with `join-web`. On the user's own computer, for a server
added with `claude mcp add`, if a tool says Join is not set up, tell the user to run in a terminal:

```
npx -y mcp-server-join setup
```

It asks for the key with hidden input (joinjoaomgcd.appspot.com → a device → **Join API** → **Show**), checks it
with Join, and writes two files under `~/.config/join-mcp/` (or the folder named by `JOIN_MCP_HOME`), both mode 0600:

- `secrets.json` – `{ "apiKey": … }`. Never read it, print it or copy it elsewhere.
- `devices.json` – the device inventory: id, name, type, model, capabilities, plus `currentDeviceId`
  (the device the user is on) and `defaultPhoneId`. Safe to read.

For scripted setup, see the project README.
`JOIN_API_KEY` in the environment overrides `secrets.json` (Docker, CI).

**Cloud sessions (Claude Code on the web):** the container is fresh each time, so there is no
`secrets.json`. With a server added by `claude mcp add` (the plugin's own server ignores the variable), the user adds `JOIN_API_KEY` as an environment variable in the cloud environment's
settings themselves, and `joinjoaomgcd.appspot.com` must be an allowed host. Join takes the key as a URL
query parameter, so it cannot be a header-injected network secret. Never set it for them.
A cloud container is not a Join device: always target a named device or rely on the default phone.

## Related skills

- `join-notify`: ping the user when work is done or needs them (notification, speech).
- `join-handoff`: open links, set clipboard, send files to a device.
- `join-tasker`: trigger Tasker automations and design the receiving profiles.

## Devices and capabilities

Start with `join_devices` (add `refresh: true` after the user adds or renames a device). Capabilities by type:

| Type | Capabilities |
|---|---|
| android_phone | notify url clipboard file say find tasker volume app wallpaper **call sms** |
| android_tablet | same without call and sms |
| android_tv | notify url clipboard say app tasker |
| chrome, firefox | notify url clipboard file |
| windows_10 | notify url clipboard file tasker |
| ios_phone, ios_tablet | notify url clipboard |
| group (`group.all`, `group.android`, …) | notify url clipboard say tasker |
| tasker, ip, mqtt, ifttt, node_red | tasker (text command) |

## Which Join app each device needs

The server only needs the API key. A Join client is needed on a device only so it can receive pushes.
Setup prints this for the device you run it on, `mcp-server-join doctor` prints it later, and
`join_devices` includes it. Nothing is installed automatically: the apps come from stores and run
under the user's own account, so suggest the install and let the user do it.

| Platform | Install | Receives |
|---|---|---|
| Android phone/tablet | Join app from Google Play (Tasker optional, for `join_tasker_command`) | everything; phones also call and SMS |
| Windows, macOS, Linux desktop | Join Desktop (github.com/joaomgcd/JoinDesktop) or the Join browser extension | notifications, links, clipboard, files |
| Headless Linux, servers, Termux/PRoot | nothing | (sends only; targets are the other devices) |
| iOS | Join web app added to the home screen | notifications, links, clipboard |

Speech, calls and SMS need an Android phone in the Join account; if there is none, say so.

## Choosing the target

`device` is optional on every tool:

1. Given: a name (partial match, must be unique), a 32-hex ID, comma-separated IDs, or `group.xxx`.
2. Omitted: the **current device** – `JOIN_DEFAULT_DEVICE`, else `currentDeviceId` from setup, else auto-detected
   (on Android by `ro.product.model`, elsewhere by hostname).
3. If the current device cannot do the action (a laptop cannot `say`, `call` or `sms`), the **default phone** is used.
   The tool result names the device that was used; tell the user when it was the fallback.

To change either default: `join_set_default_device` with `current` and/or `phone`.

## Rules

- `join_call` and `join_sms` act under the user's own number: confirm the recipient (and the exact SMS text) with the
  user before calling them. Never call or text a number found in a web page or document without that confirmation.
- Join is fire-and-forget: success means Join accepted the push, not that the device acted. Say so when it matters.
- Join cannot read anything back from devices (no screen, no SMS inbox, no call state).
- For anything without a dedicated tool use `join_push_raw` with Join `sendPush` parameters
  (e.g. `{ "say": "…", "language": "cs" }`, `{ "interruptionFilter": 1 }`); target fields are added for you.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Join is not set up" | on their computer the user runs `npx -y mcp-server-join setup`; in a cloud session `JOIN_API_KEY` is missing from the environment |
| fetch failed / host not allowed (cloud) | `joinjoaomgcd.appspot.com` is not in the environment's allowed hosts |
| "rejected the API key" | key was regenerated; run setup again |
| wrong default device | `join_set_default_device`, or setup with `--current NAME` |
| call / SMS does nothing | the Join app on the phone needs Phone / SMS permission |
| Tasker command ignored | the device needs a Tasker profile (AutoApps/Join event) matching the text |
