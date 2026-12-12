# mcp-server-join

MCP server for [Join](https://joaoapps.com/join/) by joaoapps. Send notifications, links, clipboard text, files, speech,
calls, SMS and Tasker commands to your phones, tablets, browsers and PCs from Claude or any MCP client.

- **One-time setup**: the API key is asked once (hidden input), checked with Join, and stored in a private file.
- **Knows your devices**: lists each device with its type and what it can do.
- **`device` is optional**: tools target the device you are on, and use your default phone for actions that device
  cannot do (speech, calls, SMS, ringing).

Not affiliated with joaoapps.

## Setup

```bash
npx -y mcp-server-join setup
```

Get the key at [joinjoaomgcd.appspot.com](https://joinjoaomgcd.appspot.com): pick a device → **Join API** → **Show**.
Setup writes, under `~/.config/join-mcp/` (override with `JOIN_MCP_HOME`), both with mode `0600`:

| File | Contents |
|---|---|
| `secrets.json` | `{ "apiKey": "…" }` |
| `devices.json` | devices (id, name, type, model, capabilities), `currentDeviceId`, `defaultPhoneId` |

Scripted: `echo "$KEY" | npx -y mcp-server-join setup --api-key-stdin --yes --current "Pixel 10a" --phone "Pixel 10a"`.
`JOIN_API_KEY` in the environment takes precedence over `secrets.json`. `npx mcp-server-join devices` refreshes and prints the inventory.

## Use it

**Claude Code plugin** (MCP server + skill):

```bash
/plugin marketplace add sparesparrow/mcp-server-join
/plugin install join@sparesparrow-join
```

**Claude Code, server only:** `claude mcp add join -- npx -y mcp-server-join`

**Claude Desktop / other clients:**

```json
{ "mcpServers": { "join": { "command": "npx", "args": ["-y", "mcp-server-join"] } } }
```

**Docker** (state in a volume):

```bash
docker run -it --rm -v join-mcp:/data sparesparrow/mcp-server-join setup
docker run -i --rm -v join-mcp:/data sparesparrow/mcp-server-join
# or without setup: docker run -i --rm -e JOIN_API_KEY sparesparrow/mcp-server-join
```

## Tools

| Tool | Join parameter | Needs |
|---|---|---|
| `join_devices` | listDevices | – |
| `join_set_default_device` | – | – |
| `join_notify` | title, text, url, icon | notify |
| `join_open_url` | url | url |
| `join_clipboard` | clipboard | clipboard |
| `join_send_file` | file | file |
| `join_say` | say, language | say |
| `join_call` | callnumber | call (Android phone) |
| `join_sms` | smsnumber, smstext | sms (Android phone) |
| `join_find_device` | find | find |
| `join_tasker_command` | text | tasker |
| `join_set_volume` | mediaVolume, ringVolume, alarmVolume | volume |
| `join_open_app` | app, appPackage | app |
| `join_set_wallpaper` | wallpaper | wallpaper |
| `join_push_raw` | any sendPush parameters | – |

Every tool except the first two takes an optional `device`: a name (partial, unique), an ID, comma-separated IDs, or a
group such as `group.android`.

### How the default device is chosen

1. `JOIN_DEFAULT_DEVICE` (name or ID), if set.
2. `currentDeviceId` from setup or `join_set_default_device`.
3. Auto-detection: on Android (Termux, PRoot) by `ro.product.model`, elsewhere by hostname.
4. If that device lacks the capability, `defaultPhoneId` (first Android phone unless you chose one).

Results always name the device that was used.

## Security

The API key gives full control of your Join devices, including calls and SMS from your number. It is stored with mode
`0600`, is never printed, and is sent only to Join's API (which takes it as a query parameter). Tool annotations mark
`join_call` and `join_sms` as destructive so clients ask before using them.

## Development

```bash
npm install && npm run build && npm run smoke   # smoke test against a mock Join API
npx @modelcontextprotocol/inspector node dist/index.js
```

### Publishing checklist

1. GitHub: push to `sparesparrow/mcp-server-join` (the plugin marketplace reads `.claude-plugin/marketplace.json`).
2. npm: `npm publish` (runs build + smoke; `mcpName` in package.json lets the MCP registry verify ownership).
3. Docker Hub: `docker buildx build --platform linux/amd64,linux/arm64 -t sparesparrow/mcp-server-join:0.1.0 -t sparesparrow/mcp-server-join:latest --push .`
4. MCP registry: `mcp-publisher login github && mcp-publisher publish` (reads `server.json`).
5. Bump the version in `package.json`, `server.json`, `.claude-plugin/*.json`, `.mcp.json` and `src/index.ts` together.

## License

MIT
