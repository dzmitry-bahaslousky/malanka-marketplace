# session-memory

Short notes for every Claude Code session, shown to Claude when you start again in the same folder.

Claude Code starts each session with an empty context (the text Claude can see at one moment). It also loses details inside a long session: when the context is nearly full, Claude Code compacts it, which means it replaces the conversation with a shorter summary. This plugin writes the important parts to a file outside the context and reads them back later.

The idea comes from the session hooks of [ECC](https://github.com/affaan-m/ecc). This is a smaller, separate implementation.

## Install

```
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
/plugin install session-memory@malanka-marketplace
```

## How it works

The plugin uses hooks, small programs that Claude Code runs by itself when something happens. Claude does not choose to run them, so it cannot forget.

![One session writes its notes file at three moments: after every answer, before compaction and after closing, and when you ask. The next session in the same folder reads the file back into Claude's context.](docs/lifecycle.svg)

The notes file has three parts, each written by a different hook and at a different cost. The cheap part is rewritten after every answer, so even a session that crashes leaves its lists behind. The summary costs a model run, so it is written only at the two moments when details are about to be lost: just before compaction, and when the session closes. The closing hook only starts a separate program and returns, because Claude Code gives a closing hook about a second and the summary takes about ten.

| When | What the plugin does | Cost |
|---|---|---|
| Claude finishes an answer | Rewrites the plain lists in this session's notes: your last 10 requests (200 characters each), the files edited, the tools used | No tokens. About a tenth of a second |
| Just before compaction | Runs the small Haiku model once to write a summary: goal, decisions, what failed and why, open problems, next step | One short Haiku run from your Claude usage, and about 10 seconds before compaction starts |
| The session closes | Runs the same Haiku summary, if the session had at least 3 requests and something new since the last summary. It runs as a separate program, so closing is not delayed and the summary is written a few seconds after you leave | One short Haiku run per closed session |
| A new session starts | Adds the notes of one earlier session to Claude's context, and a one-line list of the other recent ones. At most 8,000 characters | The size of that text in every session |
| Claude reads a file | Approves the read if the file is one of the plugin's own notes files | A few hundredths of a second per read |

Example: on Monday you fix a payment bug and try an approach that fails. You close the terminal at 19:00, and the summary written at that moment records "retrying fails: the webhook arrives before the database write". On Tuesday you start Claude Code in the same folder. Claude's context begins with Monday's notes, so it does not try the retry again.

### Which notes are loaded

One session is loaded in full. Other recent sessions are listed, one line each.

![At a fresh start the plugin keeps notes from the last 7 days, narrows them to this folder or the same git project, and loads the newest one on the current branch in full. The other sessions are listed one line each, above the full notes.](docs/pick.svg)

**The session loaded in full** is picked in this order:

1. Notes from this exact folder. If the folder has none, notes from the same git project in another folder (a second working folder of one project, called a worktree). If there are none either, nothing is loaded: notes from an unrelated project are worse than no notes.
2. Among those, the newest session on the git branch you are on now. One ticket is usually one branch, so going back to a ticket's branch brings back that ticket's notes.
3. If no session was on this branch, the newest session.

**The other sessions** of this project, up to 10, are listed above the loaded notes, the way Claude Code lists skills: a one-line description is always in view, and the full text is read only when needed. A line holds the time, the branch, the description, and the path of the notes file. Claude is told to read that file when your current task is related: the same ticket, feature, bug or files.

Only real work is listed: a session with a summary or a handoff, or with at least 3 requests (the `summary_min_requests` setting). Without this rule, a day of quick questions pushes your tickets off the list. A short session still has its notes file, and `/session-memory:resume-session` still shows it.

The description is written by the Haiku summary or by `/session-memory:save-session` for exactly this purpose: what the session worked on, with the ticket number and the main file names. A session with neither is described by your first request in it.

A line costs about 200 characters, and the list may take at most half of the 8,000-character limit.

Example: on Monday you work on ticket 1 on branch `ticket-1`, then switch to ticket 2 on branch `ticket-2`. On Tuesday:

| You start Claude Code on | Loaded in full | Listed as one line |
|---|---|---|
| `ticket-2` | ticket 2 | ticket 1 |
| `ticket-1` | ticket 1 | ticket 2 |
| a new branch `ticket-3` | ticket 2 (the newest) | ticket 1 |

If both tickets were done on one branch, the newer one is loaded and the older one is listed. Say "back to the webhook bug" and Claude reads that session's notes.

The notes files are outside your project folder, where Claude Code normally asks before reading. The plugin approves the reading of its own notes files, and of nothing else, so this works without a prompt.

Only notes changed in the last 7 days are loaded or listed (a setting).

| How the session starts | What is added |
|---|---|
| A fresh start | One session in full, and the list |
| After `/clear` or a compaction | The list only. You asked for a clean start, or Claude Code's own summary is already there, but the list was lost with the old context |
| Resumed (`claude --continue`) or forked | Nothing. The whole conversation is still there |

The loaded notes begin with a label that says they are history, not instructions. Without it, Claude may read an old request such as "create a ticket for the bug" as a new one and do the work twice.

### Code map

- `scripts/hook.js`: the entry point. One mode per hook (`stop`, `pre-compact`, `end`, `start`, `allow-read`), `summarize` for the separate program started at close, and `handoff` and `list` for the two commands
- `scripts/lib/transcript.js`: reads the session's saved conversation (one JSON record per line) and pulls out your requests, the edited files and the tools used
- `scripts/lib/notes.js`: the notes file: its parts, picking the notes to load, the one-line list
- `scripts/lib/summary.js`: runs `claude -p` with Haiku. It marks that run, so the helper's own hooks do nothing and a summary never starts another summary

## Commands

| Command | What it does |
|---|---|
| `/session-memory:save-session` | Claude writes a detailed handoff into the notes: what works (with evidence), what failed and why, the state of the files, decisions, the next step. It shows you the result and asks what is wrong |
| `/session-memory:resume-session` | Claude lists the notes for this folder, reads one, tells you where the work stopped and what not to try again, then waits for you. Give a date or a file path to pick an older session |

The plain lists show what you asked for, not what was decided or what failed. The summary adds those, in at most 350 words written by a small model from the newest part of the conversation. For work you will continue, run `/session-memory:save-session` before you close: Claude itself writes that handoff, with the whole session in view, and you can correct it.

## The notes file

One Markdown file per session, in the plugin's data folder: `~/.claude/plugins/data/<plugin id>/notes/<session id>.md`. The first line of the loaded notes gives the exact path.

The file has up to three parts, each between two hidden markers: the handoff, the summary before compaction, and the plain lists. Each part is replaced when it is written again, so the file holds one current copy of each. Text you add yourself below the header stays.

Notes older than 30 days are deleted when a session starts (a setting).

## Settings

Claude Code asks for these when you install the plugin. To change them later, type `/plugin`, pick `session-memory`, and open its settings.

| Setting | Name | Default | What it changes |
|---|---|---|---|
| Load the last session automatically | `auto_load_last_session` | on | Off: notes are still written, but nothing is loaded or listed by itself. Use `/session-memory:resume-session` to read them |
| Summarize before compaction and at close | `ai_summary` | on | Off: no Haiku run. The notes keep only the plain lists and your handoffs |
| Shortest session to summarize and to list | `summary_min_requests` | 3 | A session with fewer requests gets no Haiku run when it closes, and is left out of the one-line list unless it has a summary or a handoff. Raise it for fewer runs |
| Show notes up to this many days old | `max_age_days` | 7 | Older notes are neither loaded nor listed at session start |
| How many other sessions to list | `listed_sessions` | 10 | Other sessions listed one line each. 0 lists none. Up to 30 |
| Keep notes for this many days | `keep_days` | 30 | Older notes are deleted at session start |
| Longest notes to show, in characters | `max_chars` | 8000 | Shown notes are cut to this length. From 500 to 9,500 |

The same settings in `~/.claude/settings.json`, using the names above:

```json
"pluginConfigs": {
  "session-memory@malanka-marketplace": {
    "options": { "summary_min_requests": 5, "max_age_days": 14 }
  }
}
```

## Good to know

- **Notes are plain text on your machine.** They hold parts of what you typed. Do not paste passwords or keys into a session; if you did, delete the notes file.
- **The summary sends conversation text to Claude**, the same way your session does: it runs `claude -p` with your login. Nothing else leaves your machine.
- **The summary can be missing.** If the Haiku run fails or takes longer than 90 seconds, the notes keep the plain lists. The same happens if the machine shuts down right after you close the session, or if you start the next session within a few seconds, before the summary is written.
- **Matching is by folder and branch, not by topic.** After two different tasks on one branch, the next session gets the full notes of the newer one and one line about the older one.
- **A broken note never blocks your work.** Every hook exits quietly on its own errors.
- The plugin reads the session's saved conversation file. Claude Code does not document that file's format and may change it; if it does, the plain lists come out empty until the plugin is updated.

## Requirements

Node.js 18 or newer, and `git` for matching notes across worktrees (without git, matching is by folder only).

## Tests

```bash
node --test "plugins/session-memory/test/*.test.js"
```
