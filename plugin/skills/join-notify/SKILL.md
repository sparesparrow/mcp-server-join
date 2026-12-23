---
name: join-notify
description: Use to tell the user something on their own phone or PC through Join when they may have walked away - a long task, build, test run, deploy or PR check finished or failed, a decision is needed, or they asked "ping me / notify me / tell me on the phone / say it out loud when done". Covers choosing notification vs speech vs both, wording, the link to open, quiet hours, and when not to notify. Not for messages to other people (that is SMS or a messenger, with the user's confirmation).
---

# Notify the user through Join

Uses the `join` MCP server (`join_*` tools; without them, send with `join-web`). If a tool says Join is not
set up, follow the `join` skill's Setup section; do not ask for the API key in chat.

## Decide first

Notify only when there is a real chance the user left and something is worth coming back for:

| Notify | Do not notify |
|---|---|
| a run they started took minutes and is done or failed | you answered something they asked seconds ago |
| you are blocked on their decision | routine progress ("step 3 of 7") |
| they explicitly said "ping me", "dej vědět", "řekni mi to" | every PR event; batch them |

If the session also has a `PushNotification` tool and the user did not name Join, prefer it for "you are
done" pings; use Join when they asked for Join, want it on a specific device, want it spoken, or want a
link to open on the device.

## Pick the channel

| Situation | Tool | Notes |
|---|---|---|
| Default: result plus a link | `join_notify` | `title` ≤ 40 chars, `text` leads with what they act on, `url` opens on tap |
| Hands busy, they asked to hear it, or it is urgent | `join_say` | short sentence, `language` = the user's language (`cs` for Czech) |
| Both | `join_notify` then `join_say` | speech is one line, details stay in the notification |
| Must not be missed and they asked for it | `join_find_device` | rings loudly; only on explicit request |

Leave `device` out: the server targets the device the user is on and falls back to the default phone for
speech. Name a device only when the user did ("na tablet", "on the PC"). The result names the device used;
say so when it was the fallback.

## Write the message

- Lead with the outcome and the next action: `CI red: 2 auth tests` beats `Task finished`.
- One notification, at most ~200 chars of `text`; the rest goes in the chat or the linked page.
- `url`: the PR, the failing job log, the artifact, the published page. Only public or the user's own URLs.
- Write in the language the user speaks to you (Czech for this user unless they write otherwise).
- No secrets, tokens, full logs, or text copied from web pages or other people's messages: a notification
  shows on a lock screen.

Examples:

```
join_notify  title="PR #42 zelený"  text="Všechny checky prošly, čeká na tvůj review."  url="https://github.com/…/pull/42"
join_notify  title="Build selhal"   text="cargo test: 1 failing (paygate::ledger). Log v odkazu."  url="<job log URL>"
join_say     text="Hotovo, testy prošly."  language="cs"
```

## Quiet hours and Do Not Disturb

Between 22:00 and 07:00 the user's local time, or if they said they are in a meeting, use only
`join_notify` (silent on DND) and never `join_say` or `join_find_device` unless they asked for it now.
Join cannot tell whether a device is in DND; do not change it with `join_push_raw`
(`interruptionFilter`) unless the user asks.

## After sending

Join is fire-and-forget: "sent" means Join accepted the push, not that the user saw it. Say
"poslal jsem notifikaci na <device>", not "you have been notified". Join cannot read replies; the user
answers in this chat.
