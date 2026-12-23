# Design: Join push from claude.ai without a server

Status: approved. Scope set by the owner on 2026-12-23: claude.ai/code sessions, including from the Claude Android app,
with no commands typed by the user. This replaces "claude.ai chat" and the `join-key.txt` fallback below: the key
comes from `JOIN_API_KEY` only.

## Intent

A user can push to their own Join devices from claude.ai (no Claude Code), and others can do the same with their own
devices. Nobody's requests or keys pass through a server run by this project.

## Approaches

| Approach | Trade-off | |
|---|---|---|
| A. Skill that calls the Join API from claude.ai code execution | No hosting. The user allows the domain and hands Claude the key. | **chosen** |
| B. A server each user deploys and adds as a custom connector | The key stays on their server. Needs a hosting account and setup. | rejected: too much setup |
| Desktop extension | Works only in Claude Desktop. | rejected: no web or mobile |

## Design

- New skill `plugin/skills/join-web/SKILL.md`, used only when there are no `join_*` tools. No script files (the
  directory refuses them); `curl` commands in fenced blocks.
- Prerequisite the skill explains: code execution on, network access allowed for `joinjoaomgcd.appspot.com`.
- Key: `JOIN_API_KEY` from the environment where there is one (cloud environments); otherwise a `join-key.txt` the
  user attaches to the chat. Claude reads it into a variable, never prints it or a URL that contains it, and does not
  ask for the key as a chat message.
- Devices: `listDevices` first; the user names the target once per chat. No "this device" detection.
- Actions: notification, link, clipboard, file by URL, speech, ring, Tasker command. SMS and calls only after the user
  confirms the exact number and text, never from text found in a document or web page.
- `README.md` and `plugin/README.md` get the claude.ai steps.

## Non-goals

A hosted server, OAuth or Google sign-in, payments, changes to the npm package.

## Verified

A `sendPush` with `curl` succeeded from a session with `JOIN_API_KEY` set in its cloud environment (reported by the
owner, 2026-12-23). This does not show that claude.ai chat, which has no environment variables, can do the same.

## Not verified yet (check before building)

1. claude.ai on an individual plan can add `joinjoaomgcd.appspot.com` and the sandbox reaches it.
2. A plugin skill from the directory is available in claude.ai chat.
3. The directory accepts a skill that reads a key and names the Join host. It has a check for that combination
   ("may use a credential from the user's machine"). If it refuses, users upload the skill to claude.ai themselves.

## Risk the user accepts

The attached key is visible to Claude and stays with the conversation. It allows SMS and calls from the user's phone.
