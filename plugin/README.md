# Device push (sparesparrow)

Skills that help Claude reach your own devices through [Join](https://joaoapps.com/join/) by joaoapps:
notifications, links, clipboard text, files, speech, calls, SMS and Tasker commands.

Not affiliated with joaoapps.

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
| `join` | setup, devices, choosing the target |
| `join-notify` | tell you when work is done or needs you |
| `join-handoff` | open links, set the clipboard, send files |
| `join-tasker` | trigger Tasker automations |
