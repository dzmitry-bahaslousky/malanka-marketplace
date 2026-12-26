# verify-yourself

Before Claude finishes work that changed something, it is sent back once to check that work against your request.

Example: you ask for an example in a file, an updated README and a check that the page opens. Claude does the first two and is about to say "done". The plugin sends it back, Claude goes through your message point by point, sees that the page was never opened, opens it, and only then answers.

## How it works

1. **Claude is about to finish an answer.** Claude Code runs the plugin's hook, a small program, at that moment (the `Stop` event).
2. **The hook looks for changes since your last message**: edited files, commands such as `rm` or `git commit`, calls that change something in a connected service. It reads them from the session's transcript. If there are none, it stays silent, so questions and discussions work as before.
3. **It sends Claude back once per message**, with the list of changes and this check:
   - every point of the request, and the evidence for it: a command that ran, a page that was opened
   - changes nobody asked for, and leftovers
4. **Claude acts on what it finds.** A missed point is finished. Anything that needs a new permission or a decision becomes a question. An improvement beyond the request is only offered.
5. **You get the complete answer again**, with what is still unchecked said plainly.

The check cannot loop: the hook remembers the message it has checked, and never asks while Claude is already continuing because of a hook. If the hook itself fails, Claude finishes as if the plugin were not there.

## Install

```
/plugin install verify-yourself@malanka-marketplace
```

Needs Node.js. There are no accounts, keys or outside services.

## Switch it off for one run

Set `VERIFY_YOURSELF=off`, for example in a scheduled job:

```bash
VERIFY_YOURSELF=off claude -p "..."
```

## Limits

- **Claude checks itself.** If it misread your request, it may check against the same wrong reading.
- **Edits are certain, commands are a guess.** The hook knows common commands and typical names of service calls. A change made by an unusual script can be missed, and a download for research can cause a check that was not needed.
- **It costs one more step** in every answer that changed something, and you see the answer twice in the terminal.
- **Scratch files do not count**: files in the system's temporary folder, and Claude Code's own plans.
- **Work of helpers (subagents) counts.** While one is still running, the check waits for it.
- The transcript format belongs to Claude Code and is not documented. If it changes, the plugin goes silent.

## Code map

- `scripts/hook.js`: the entry point, decides whether to send Claude back
- `scripts/lib/transcript.js`: finds your last message and the tool calls after it
- `scripts/lib/changes.js`: decides which tool calls changed something
- `scripts/lib/message.js`: the text of the check
- `scripts/lib/state.js`: remembers which message was checked

Ideas came from [taskmaster](https://github.com/blader/taskmaster) (go through the request point by point), [jev-belay](https://github.com/valentynkit/jev-belay) (stay silent without changes, send back once) and the [verification-before-completion](https://github.com/obra/superpowers/blob/main/skills/verification-before-completion/SKILL.md) skill (evidence before claims).

## In Codex

Works in Codex as well. Allow the hook once with `/hooks`.
