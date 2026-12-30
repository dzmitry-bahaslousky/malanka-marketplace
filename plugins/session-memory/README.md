# session-memory

Short notes for every Claude Code session. When you start again in the same folder, Claude is told which earlier sessions exist and reads the notes of the one your task needs.

Claude Code starts each session with an empty context (the text Claude can see at one moment). It also loses details inside a long session: when the context is nearly full, Claude Code compacts it, which means it replaces the conversation with a shorter summary. This plugin writes the important parts to a file outside the context and reads them back later.

The idea comes from the session hooks of [ECC](https://github.com/affaan-m/ecc). This is a smaller, separate implementation.

## Install

```
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
/plugin install session-memory@malanka-marketplace
```

## How it works

The plugin uses hooks, small programs that Claude Code runs by itself when something happens. Claude does not choose to run them, so it cannot forget.

![One session writes its notes file at three moments: after every answer, before compaction and after closing, and when you ask. The next session in the same folder is shown a list of the earlier sessions, and Claude reads the notes file of the one it needs.](docs/lifecycle.svg)

The notes file has three parts, each written by a different hook and at a different cost. The cheap part is rewritten after every answer, so even a session that crashes leaves its lists behind. The summary costs a model run, so it is written only at the two moments when details are about to be lost: just before compaction, and when the session closes. The closing hook only starts a separate program and returns, because Claude Code gives a closing hook about a second and the summary takes about ten.

| When | What the plugin does | Cost |
|---|---|---|
| Claude finishes an answer | Rewrites the plain lists in this session's notes: your last 10 requests (200 characters each), the files edited, the tools used | No tokens. About a tenth of a second |
| Just before compaction | Runs the small Haiku model once to write a summary: description, keys, goal, decisions, what failed and why, open problems, next step | One short Haiku run from your Claude usage, and about 10 seconds before compaction starts |
| The session closes | Marks the notes as closed. Runs the same Haiku summary, if the session had at least 3 requests (or 20 tool calls) and something new since the last summary. It runs as a separate program, so closing is not delayed and the summary is written a few seconds after you leave | One short Haiku run per closed session |
| A new session starts | Adds a list of the earlier sessions to Claude's context, a few lines each. No session is loaded in full. At most 8,000 characters | The size of that text in every session, about 600 characters per listed session |
| You send a request | Compares your words with the keys of the earlier sessions. On a match, adds a pointer to that session's notes | No tokens unless there is a match. A few hundredths of a second |
| Claude reads a file | Approves the read if the file is one of the plugin's own notes files, and counts it | A few hundredths of a second per read |

Example: on Monday you fix a payment bug and try an approach that fails. You close the terminal at 19:00, and the summary written at that moment records "retrying fails: the webhook arrives before the database write". On Tuesday you start Claude Code in the same folder and say "the webhook bug is back". Claude sees Monday's session in its list, reads its notes, and does not try the retry again.

### Which notes Claude gets

No session is loaded in full. Which one matters depends on what you are about to ask, and that is not known when a session starts. Loading "the newest" was a guess: with several sessions open at once, or a timer job in between, the guess is a session you do not care about, and its old requests sit in Claude's context.

So Claude gets a list, and reads a notes file when it needs one.

![At a start the plugin shows Claude a list of the earlier sessions of this folder and loads none of them. When a request names something a session was about, the plugin points Claude at that session, and Claude reads that one notes file.](docs/pick.svg)

**1. The list at the start.** Up to 5 earlier sessions, newest first, each like this:

```
- 2026-12-04 09:14 · closed · summary
  ORD-120 discount fix: DiscountStrategy and DiscountRounder, MR !57 open
  Keys: ORD-120, ORD-98, !57, DiscountRounder, MAX_DISCOUNT
  Left open: rounding rule not decided yet
  Notes: ~/.claude/plugins/data/.../notes/<session id>.md
```

- **First line:** when it last changed, the git branch if there is one, `closed` or `still open`, and what the notes hold: `handoff`, `summary`, or `lists only`. A session that never said it closed (a killed terminal) counts as closed after an hour of silence.
- **Description:** written by the Haiku summary or by `/session-memory:save-session` for exactly this purpose. A session with neither is described by your first request in it.
- **Keys:** the exact names the session was about: ticket keys, merge request numbers, file and module names, error codes. The summary lists them. For a session without a summary they are taken from the description and the edited files.
- **Left open:** the first open problem, or the next step.

Above the list Claude is told what to do with it: before the first answer, and whenever you turn to another task, compare the request with the list; read the notes of a related session and say so; when unsure, read; and before calling something from the notes undone, check it.

**2. The pointer at a request.** Claude can overlook a line in a list. An exact name in your request is too good a sign to leave to its attention, so the plugin checks it by itself, with no model: it compares your request with the keys of each earlier session. On a match Claude gets one more note: "this request mentions ORD-120, which an earlier session worked on: read its notes before you answer". A session is pointed at once per session.

Only names count as keys for this check: a word with a digit, a joining sign or a capital inside (`ORD-120`, `!57`, `webhook.ts`, `DiscountRounder`). A name that many sessions share counts for little: a repository every session touched points nowhere, while a ticket that took three sessions points at those. The project's own name never counts, and neither do files that most projects have, such as `README.md`, `package.json` or `plugin.json` (a path to one of them does), version numbers, and a part of a longer name: `feature/spec` is not found in `feature/spec-check`. A name with a digit is, so `ORD-120` is found in `feature/ORD-120-lock`.

**Which sessions are listed.** Those of this exact folder, and those of the same git project in another folder (a second working folder of one project, called a worktree). Never those of an unrelated project. Only real work: a session with a summary or a handoff, with at least 3 requests (the `summary_min_requests` setting), or with 20 tool calls. Without this rule a day of quick questions and timer jobs pushes your tickets off the list. A short session still has its notes file, and `/session-memory:resume-session` still shows it. Only notes changed in the last 7 days are listed (a setting).

The notes files are outside your project folder, where Claude Code normally asks before reading. The plugin approves the reading of its own notes files, and of nothing else, so this works without a prompt.

| How the session starts | What is added |
|---|---|
| A fresh start, after `/clear`, or after a compaction | The list. In the last two cases it was lost with the old context |
| Resumed (`claude --continue`) or forked | Nothing. The whole conversation is still there |

The list begins with a label that says the notes are history, not instructions. Without it, Claude may read an old request such as "create a ticket for the bug" as a new one and do the work twice.

**Notes get old.** They show how things were on their date. Claude is told to check before it calls something from the notes undone or broken, and to name the date of the notes when it cannot check. This is an instruction, not a guarantee.

**Is it used?** "Load on need" only works if Claude does read. The plugin counts three things: starts where the list was shown, requests that named an earlier session, and notes files Claude read. Ask Claude "are the session notes used", or run the `stats` mode of `scripts/hook.js`.

### Code map

- `scripts/hook.js`: the entry point. One mode per hook (`stop`, `pre-compact`, `end`, `start`, `prompt`, `allow-read`), `summarize` for the separate program started at close, `handoff` and `list` for the two commands, and `stats`
- `scripts/lib/transcript.js`: reads the session's saved conversation (one JSON record per line) and pulls out your requests, the edited files and the tools used
- `scripts/lib/notes.js`: the notes file: its parts, which sessions are listed, the entry of one session, its keys, and the match between a request and the keys
- `scripts/lib/secrets.js`: replaces the values of passwords, tokens and keys with `***`
- `scripts/lib/stats.js`: the count of lists shown, pointers given and notes read
- `scripts/lib/summary.js`: runs `claude -p` with Haiku. It marks that run, so the helper's own hooks do nothing and a summary never starts another summary

## Commands

| Command | What it does |
|---|---|
| `/session-memory:save-session` | Claude writes a detailed handoff into the notes: what works (with evidence), what failed and why, the state of the files, decisions, the next step. It shows you the result and asks what is wrong |
| `/session-memory:resume-session` | Claude lists the notes for this folder, reads the newest that has a handoff or a summary, tells you where the work stopped and what not to try again, then waits for you. Give a date or a file path to pick an older session |

The plain lists show what you asked for, not what was decided or what failed. The summary adds those, in at most 380 words written by a small model from the newest part of the conversation. For work you will continue, run `/session-memory:save-session` before you close: Claude itself writes that handoff, with the whole session in view, and you can correct it.

## The notes file

One Markdown file per session, in the plugin's data folder: `~/.claude/plugins/data/<plugin id>/notes/<session id>.md`. Each entry of the list gives the exact path.

The file has up to three parts, each between two hidden markers: the handoff, the summary before compaction, and the plain lists. Each part is replaced when it is written again, so the file holds one current copy of each. Text you add yourself below the header stays.

Notes older than 30 days are deleted when a session starts (a setting).

## Settings

Claude Code asks for these when you install the plugin. To change them later, type `/plugin`, pick `session-memory`, and open its settings.

| Setting | Name | Default | What it changes |
|---|---|---|---|
| Show earlier sessions to Claude | `auto_load_last_session` | on | Off: notes are still written, but nothing is listed and no pointer is given. Use `/session-memory:resume-session` to read them. The name is from the time when one session was loaded in full |
| Summarize before compaction and at close | `ai_summary` | on | Off: no Haiku run. The notes keep only the plain lists and your handoffs |
| Shortest session to summarize and to list | `summary_min_requests` | 3 | A session with fewer requests (and fewer than 20 tool calls) gets no Haiku run when it closes, and is left out of the list unless it has a summary or a handoff. Raise it for fewer runs |
| Show notes up to this many days old | `max_age_days` | 7 | Older notes are not listed at session start |
| How many earlier sessions to list | `listed_sessions` | 5 | Sessions listed, a few lines each. 0 lists none. Up to 30 |
| Keep notes for this many days | `keep_days` | 30 | Older notes are deleted at session start |
| Longest list to show, in characters | `max_chars` | 8000 | The list may take this much; a session that does not fit whole is left out. From 1,500 to 9,500 |

The same settings in `~/.claude/settings.json`, using the names above:

```json
"pluginConfigs": {
  "session-memory@malanka-marketplace": {
    "options": { "summary_min_requests": 5, "max_age_days": 14 }
  }
}
```

## Good to know

- **Notes are plain text on your machine.** They hold parts of what you typed.
- **Passwords, tokens and keys are replaced with `***`**, in the notes and in the text sent to the model that writes the summary (Haiku or Codex). Covered are values given to a name (`DB_PASSWORD=...`, `"apiKey": "..."`, `password: ...`), options such as `--password ...`, `Bearer ...`, passwords in a URL, and the known forms of keys from GitHub, GitLab, AWS, Slack, OpenAI, Anthropic, Google, Stripe and others. The model is also told never to write a secret, not even a part of one.
- **This is not a guarantee.** A password in a plain sentence ("the password is ...") is not recognised. Do not paste secrets into a session; if you did, delete the notes file and change the secret. Notes written before version 0.5.0 are not cleaned: delete them if they may hold one. Claude Code's own saved conversation is not changed either.
- **The summary sends conversation text to Claude**, the same way your session does: it runs `claude -p` with your login. Nothing else leaves your machine.
- **The summary can be missing.** If the Haiku run fails or takes longer than 90 seconds, the notes keep the plain lists. The same happens if the machine shuts down right after you close the session, or if you start the next session within a few seconds, before the summary is written.
- **The pointer works on exact names, not on meaning.** "Continue ORD-120" is matched; "continue the discount thing" is not, and is left to Claude and the list. Notes written before version 0.2.0 have no keys line, so their keys are taken from the description and the edited files.
- **An open session has no summary yet.** The summary is written at compaction and at close. A session that is still running is listed as `still open`, usually with `lists only`.
- **A broken note never blocks your work.** Every hook exits quietly on its own errors.
- The plugin reads the session's saved conversation file. Claude Code does not document that file's format and may change it; if it does, the plain lists come out empty until the plugin is updated.

## Requirements

Node.js 18 or newer, and `git` for matching notes across worktrees (without git, matching is by folder only).

## Tests

```bash
node --test "plugins/session-memory/test/*.test.js"
```

## In Codex

Works in Codex too, and both tools keep their notes in one folder: a new session in either is told about the earlier sessions of both. A note from Codex is marked `Codex` in the list. Summaries of a Codex session are written through Codex. Reads of notes are counted in Claude Code only. Settings go to `~/.config/malanka-marketplace/session-memory.json`, see [Codex](../../README.md#codex).
