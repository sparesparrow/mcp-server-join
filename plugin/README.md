# Device push (sparesparrow)

Skills that help Claude reach your own devices through [Join](https://joaoapps.com/join/) by joaoapps:
notifications, links, clipboard text, files, speech, calls, SMS and Tasker commands.

Not affiliated with joaoapps.

## Claude Code on the web and in the mobile app

No commands to type. Once, on the web, open your cloud environment's settings at claude.ai/code, add the environment
variable `JOIN_API_KEY` and allow the host `joinjoaomgcd.appspot.com`. Then ask Claude in a session, for example
"send this link to my phone". The `join-web` skill does the rest. Anyone who can use that environment can read the
key, so keep it in a personal one.

## The MCP server is added separately

This plugin holds skills only. They use the tools of the open-source `mcp-server-join` server, which runs on your
computer. In Claude Code, add it with:

```
claude mcp add join -- npx -y mcp-server-join
```

Then follow the setup steps in the [project README](https://github.com/sparesparrow/mcp-server-join#readme).

## Skills

| Skill | Use |
|---|---|
| `join-web` | send from a cloud session without the server |
| `join` | setup, devices, choosing the target |
| `join-notify` | tell you when work is done or needs you |
| `join-handoff` | open links, set the clipboard, send files |
| `join-tasker` | trigger Tasker automations |
