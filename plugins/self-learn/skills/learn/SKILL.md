---
name: learn
description: Save how a task was done in this session as a skill, now, so later sessions know it. Use when the user types /self-learn:learn, or says "save this as a skill", "learn this", "remember how to do this", "make a skill of this" about a procedure that worked, also from an earlier session the user names ("learn from yesterday's deploy session"). Not for preferences such as "always do X", which belong in memory.
---

# Learn a skill now

The self-learn plugin writes skills by itself after a session closes, when it notices a working way that was found after a failure. This skill is for the moment the user already knows: this is worth keeping. You write the skill, with the whole session in view, and the plugin stores it like every other learned skill: marked as its own, counted when used, archived when unused for long.

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead. Leave the other variables in the commands as they are, also as arguments: they are empty there, and the program finds the values itself. It saves outside the project, so a command that changes something may need the user's approval. Claude Code and Codex share what is learned.

## Session start: learn from a past session

The user may ask to learn from an earlier session instead of this one: "/self-learn:learn from yesterday's deploy session", "learn from session 3f2a", "go through my last sessions". Do it once, on request; nothing runs by itself.

1. **List the sessions of this project** (reads only, changes nothing):

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" history
   ```

   Each line has the start of the session id, the date, the number of requests, the session's name when it has one, and its first request.
2. **Read the one the user means**, by the start of its id, its name, or words of its first request:

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" history <id-start or words>
   ```

   When several sessions match, it lists them: ask the user which one, or use a longer id start. When the user asked to go through the history, read the sessions they point at one by one; do not read every session.
3. **Continue with the steps below**, with that session's conversation in place of this one. Save as usual, with this session's id `${CLAUDE_SESSION_ID}`. Change nothing in the old session's files.

## Steps

1. **Say what the procedure is**, in one sentence: the kind of task, and the way that worked. Take it from `$ARGUMENTS` when the user named it there. When the session holds several candidates and the user named none, ask which one. Do nothing else until that is clear.
2. **Look at what exists:**

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" list
   ```

   If a skill under `SKILLS` covers the same tool or kind of task, improve that one: read its `SKILL.md` and the files in its `references` folder, keep what is still right, add the new error or case as its own section, and use its name in step 6. Do not write a second skill for one tool.
   Also look at the skills this session lists that self-learn did not write (by hand in `~/.claude/skills` or `.claude/skills`, or from a plugin). If one of them already covers the tool, do not write a skill: show the user what to add to that skill's `SKILL.md`, and change it only after they say yes.
3. **Choose the name and where it applies.**
   - Name: lowercase words joined by dashes, at most five, naming the tool or system and, when needed, the kind of task; never one error or one case. `google-chat`, `upload-plugin-to-stand`; not `google-chat-send-message-no-threads` or `upload-limits-plugin-and-restart-limits-service`.
   - Project (the default): the procedure needs something of this project, such as its services, environments, repositories or ticket keys.
   - Global: it is about a tool that is the same in every project (Claude Code and its plugins, a chat or ticket tool, git, the shell) and needs nothing of this project.
4. **Load the writing rules:** the skill `skill-authoring:create`, with the argument "write down a way that worked". Take from it only how to word the description, what to leave out and how strict to be. The form, the limits and the place of the skill are the ones below, and they win where the two differ. If that skill is not there, go on with the rules below.
5. **Write the skill** to a file in the session's scratchpad or temporary folder, in exactly this form:

   ```
   VERIFIED: one line: the command or test that passed in this session, or "not verified"
   DESCRIPTION: one line, at most 300 characters: the tool, when to use the skill, and the short error messages it covers
   BODY:
   ## When to use
   ## Steps
   ## Errors
   ### <error message, exactly as it appears>
   ## Pitfalls
   ## How to verify
   FILE: references/<topic>.md
   # <Topic>
   <the steps of that case>
   ```

   `## Errors` holds one `###` section per error or case, each with its fix as numbered steps. Leave it out when there are none.

   The `FILE:` parts are optional, one per reference file, after the body. The body is loaded in full on every use, so put there what most uses need. A case that only some uses need (one kind of input, a fallback tool, a long script, a rare error) goes into a reference file, and the body says when to read it. When you improve a skill that has reference files, give only the files you add or change; the others stay.

   Follow the rules below.
6. **Save it:**

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" learn "${CLAUDE_SESSION_ID}" <name> < /path/to/skill.txt
   ```

   Add the word `global` after the name for a global skill. The command prints the path of the saved `SKILL.md`, then what the check of skill-authoring found in it. Fix each `ERROR` in your text file and save again under the same name. Fix a `WARN` when it is right for this skill: a path of this machine can be what the skill is about. If it says the name belongs to a skill the plugin did not write, choose another name: the user's own skills are never overwritten.
7. **Check it.** Read the saved file. Until then the skill is not saved; do not say it is.
8. **Show the user** the name, where it applies and the text, and ask whether anything is wrong or missing. Fix the file and save again under the same name if so.

## Rules every skill follows

- It starts with a check before the work: a quick command or look that tells whether the skill fits the case at hand.
- It holds only what changes what Claude does. Background and things Claude does well anyway stay out.
- Each step can be checked: a command, a file, a value, an expected output.
- "How to verify" names a concrete command or result.
- Skills are cleaned up, not only grown: when improving one, also remove steps that are never needed, steps that are always skipped while the task still works, and one of two rules that disagree.

## Rules for the text

- Write for the whole kind of task, not for the one case of this session. A name that belongs only to this case (which plugin, which service, which ticket or test) becomes a placeholder such as `<PLUGIN>`, with a short note on how to find the right value next time. Give this session's values once, as an example. The description names no case-only values.
- State only what this session showed to work: a command or test passed, or the user said it works. What was tried and failed goes under Pitfalls, with the reason.
- The description uses the words someone would use on meeting the task or the error, including the exact error text when there is one. It is the only part Claude always sees, so it decides whether the skill is ever used.
- Number the steps. Keep commands, file names, settings and error texts exactly as they were.
- Never copy a password, token or key. Write a placeholder such as `<API_KEY>` and say where the real value comes from.
- Write for a reader who has not seen this conversation. No "as discussed", no names of people.
- The body stays under 6,000 characters, in English. When improving a skill that is already near that, cut repeats and move rare cases into a reference file before you add; never drop a working step or an error section. The plugin does not save a body or a reference file over 8,000 characters, or more than 8 reference files.
- The `VERIFIED` line goes into the skill's `.learned` file as its proof. Name the exact command or test that passed, such as `make test passed (48 tests)`. Write `not verified` when nothing confirmed it.

## When not to save

- **A preference** ("always write commit messages in English") is not a procedure. Save it in memory instead.
- **A fix that now lives in the code** needs no skill: the code is the record.
- **Nothing was confirmed.** If the session did not show the way working, say so and ask the user whether to save it anyway, with `VERIFIED: not verified`.
- **It would not generalize.** Ask: would it help in another project or on another day, in another task, does it name something that was missing, and will it come up again? If the answer is mostly "no", tell the user and do not save it unless they insist.
