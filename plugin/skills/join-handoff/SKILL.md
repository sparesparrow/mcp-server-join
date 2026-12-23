---
name: join-handoff
description: Use to move something from this session to one of the user's own devices through Join - open a link on the phone or PC, put text (a command, address, code, snippet) on a device's clipboard, send a file, open an app, or set a wallpaper. Triggers on "send it to my phone", "otevři to na mobilu", "dej mi to do schránky", "pošli soubor na PC", "open this on my laptop", "continue on the phone". Not for messages to other people.
---

# Hand off to a device with Join

Uses the `join` MCP server (`join_*` tools; without them, send with `join-web`). Start with `join_devices` if you do not yet know the user's
devices or the target is ambiguous; it lists each device's capabilities.

## What to send with which tool

| The user wants | Tool | Works on |
|---|---|---|
| a page, PR, map, deep link opened | `join_open_url` | phones, tablets, browsers, Windows, iOS |
| text ready to paste | `join_clipboard` | phones, tablets, browsers, Windows, iOS |
| a file | `join_send_file` with a **public URL** | phones, tablets, browsers, Windows |
| an app opened | `join_open_app` (`app` name or `package`) | Android |
| a wallpaper set | `join_set_wallpaper` with an image URL | Android |
| a heads-up with a link they open later | `join_notify` with `url` | everything |

If the target lacks the capability, the tool falls back to the default phone or fails; do not retry on a
device that cannot do it, tell the user which devices can (from `join_devices`).

## Choosing the device

- "phone", "mobil" → leave `device` out if the user is on the phone, else the default phone's name.
- "PC", "laptop", "počítač" → the `windows_10`, `chrome` or `firefox` device; if there are several, ask once
  or use the one marked current.
- "everywhere" → a group, e.g. `group.all` (notifications, links, clipboard, speech and Tasker commands).

## Files

Join pushes a URL; the device downloads it. A file that exists only in this session or container has no
URL. Options, in order:

1. It is already public (GitHub release asset, raw file in a public repo, published artifact): send that URL.
2. It belongs in a repo: commit and push, then send the raw or blob URL (private repos need the user signed
   in on the device).
3. Otherwise say it cannot be sent directly and offer to put the content on the clipboard (text only, under
   10 000 chars) or to publish it somewhere the user chooses.

Never upload the user's files to a third-party paste or file host on your own initiative.

## Clipboard rules

- Clipboard content is visible to every app on the device and may be kept in clipboard history. Never put passwords, API keys, tokens, recovery codes or private keys there.
- One item per push; the last push wins. For several items, send them one at a time only when the user is
  pasting them one at a time, otherwise join them with newlines.

## Confirm in one line

Report what went where, in the user's language: "Opened the PR link on your phone." If the server used the fallback device,
say so. Join cannot confirm the device acted.
