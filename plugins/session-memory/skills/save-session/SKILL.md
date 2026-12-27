---
name: save-session
description: Write a detailed handoff note for the current session so a later session can continue the work without repeating dead ends. Use when the user types /save-session, or asks to save the session, write a handoff, or "remember where we stopped" before closing, clearing or compacting.
---

# Save session

Write a handoff for a reader who has not seen this conversation: a later Claude session that starts with an empty context. The session-memory plugin stores it in this session's notes file. Later sessions in this folder see a few lines about it (the description, the keys, what is left open) and read the file when their task is related.

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead. Leave the other variables in the commands as they are, also as arguments: they are empty there, and the program finds the values itself. The notes folder is outside the project, so the command may need the user's approval.

## Steps

1. **Write the handoff** in Markdown with the sections below. Use only what this conversation shows.
2. **Save it.** Write the text to a file in the session's scratchpad or temporary folder, then run:

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" handoff "${CLAUDE_SESSION_ID}" < /path/to/handoff.md
   ```

   The command prints the path of the notes file. Saving again replaces the earlier handoff of this session.
3. **Check it.** Read the notes file and confirm the handoff is in it. Until then the handoff is not saved; do not say it is.
4. **Show the user** the handoff and the file path, and ask whether anything is wrong or missing. Fix it and save again if so.

## Sections

Keep the headings and their order. Write "none" where there is nothing to say.

- `### Description` — one line of at most 30 words: what this session worked on, with the ticket number, the feature or bug, and the main file or module names. Later sessions see only this line in their list of earlier sessions and use it to decide whether to read these notes, so use the words you would use when coming back to this work.
- `### Keys` — one line: the exact names this session was about, separated by commas, at most 15. Ticket keys, merge or pull request numbers, repository, module, class and file names, setting names, error codes, each exactly as written. No sentences. The plugin compares this line with what the user types in a later session to find these notes again.
- `### Goal` — what is being built or fixed, and why.
- `### What works` — each item with its evidence, such as "test X passes" or "returns 200". An item without evidence goes under "Not tried yet".
- `### What failed, and why` — each approach that did not work, with the exact reason and the exact error text. This is the most important section: it stops the next session from trying the same thing again.
- `### Not tried yet` — ideas and unproven claims.
- `### State of the files` — what is changed, what is half done, what is not committed.
- `### Decisions` — what the user decided or approved, in their words where possible.
- `### Open questions` — what is blocked and on whom.
- `### Next step` — the one exact action to take first.

## Rules

- Keep proven facts apart from guesses, and mark each guess as one.
- Keep file paths, commands, identifiers and numbers exact.
- Leave out secrets: passwords, tokens and keys do not belong in notes.
- Stay under about 500 words. A later session reads the whole file when it needs it.
