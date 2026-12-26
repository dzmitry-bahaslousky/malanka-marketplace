---
name: manage
description: Show what the self-learn plugin has learned — the habits it counted or saved and the skills it wrote — and remove, approve or widen them. Use when the user types /self-learn:manage, asks what Claude has learned, wants to delete a learned habit or skill, wants to approve learned items that wait for an answer, asks what the plugin's background reviews cost, or wants to run, check or undo the tidy-up that merges twin skills.
---

# Manage what was learned

The self-learn plugin reviews each session after it closes. It saves habits (preferences the user repeated) and writes skills (how a recurring task is done). This skill shows them and changes them on request.

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead. Leave the other variables in the commands as they are, also as arguments: they are empty there, and the program finds the values itself. It saves outside the project, so a command that changes something may need the user's approval. Claude Code and Codex share what is learned.

## Steps

1. **List everything:**

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" list
   ```

   The output has up to six parts:
   - `HABITS`: an id such as `H3`, where the habit is active (`all projects`, `project <name>`, or `counting` when it was seen too few times to be saved yet), and its text.
   - `ALSO IN CLAUDE MEMORY`: preferences Claude loads that self-learn did not write: the lines of this project's `MEMORY.md` (Claude's own memory notes) and lines the user added to `~/.claude/rules/habits.md`. They have no id. The commands below do not work on them.
   - `SKILLS`: the name, where it is active, the dates, the description, a `was:` line with its old names after a merge or rename, a `verified:` line (the command or test that proved it works, or `not verified`) and the file. A skill whose step Claude broke has a `a step was broken in N sessions` line. A skill that was used and checked has two more lines: how often it helped, and what its last check said and did (kept or rewritten). A skill that a check archived is no longer listed: `runs` shows it under `LAST REVIEWS` as `archived`, and its folder is in the plugin's `archive` folder.
   - `OTHER SKILLS IN REACH`: how many skills the user wrote by hand or got from plugins. The review sees them so it writes no twin of them; self-learn never changes them.
   - `TIDY-UP`: the report line of the last weekly tidy-up (for example `tidy-up: merged 4 Google Chat skills into google-chat`), when the next one is due, and the last merges: which skills went into which, the archive folder that holds the old ones, and the command to undo it.
   - `WAITING FOR AN ANSWER`: items the user has to approve. Habits and skills are normally saved without a question; only four kinds wait. A `proposal for skill` item: a session, or the tidy-up, found something for a skill self-learn did not write (by hand, or from a plugin), and self-learn never edits such a skill. An `archive skill` item: a later session showed that skill to be no longer needed, and the line says why. A habit with a `says the opposite of:` line under it: saving it would leave Claude with two instructions that disagree. An `automatic check` item: a saved habit or a skill step was broken in two sessions, so rewriting its text would not help; the `idea:` line proposes a hook or test that would catch it. These items are not announced at a session start; they are seen only here.
   - A habit line can end with `broken in N sessions`: Claude did not follow the saved habit that many times.
2. **Tell the user** what is there, grouped the same way, in a few lines. Put the waiting items first when there are any. Do not print file paths unless asked.
3. **Do what the user asks**, with the same program:

   | The user wants to | Command |
   |---|---|
   | see a waiting item in full, with the file of the skill it names | `show P2` |
   | save a waiting item, or archive the skill an `archive skill` item names | `approve P2`, or `approve all` |
   | take an `automatic check` item (it prints the idea; nothing is installed) | `approve P2` |
   | drop a waiting item | `reject P2`, or `reject all` |
   | remove a habit | `remove H3` |
   | remove a skill | `remove <skill-name>` (moves it to the plugin's archive; nothing is deleted) |
   | make a habit or skill apply to every project | `global H3` or `global <skill-name>` |
   | know what the plugin's model runs cost | `runs`, or `runs 30` for the last 30 days |
   | see a `proposal for skill` item in full, with the file to change | `show P2` |
   | see what the tidy-up would merge, without changing anything (one cheap model run, under a minute) | `tidy --dry-run` |
   | run the tidy-up now instead of waiting for the week | `tidy` (starts in the background; run `list` after a few minutes for its report) |
   | link the skills of Claude Code and Codex to each other now; it also happens by itself at each start | `share` |
   | undo a merge: the old skills come back, the merged one goes to the archive | `undo-merge <merged-skill-name>` |

   For a habit that says the opposite of another line, show the user both texts and ask which one holds. A new session in that project gets a note about such a habit at its start, so you may arrive here with the user's answer already given:
   - **The new habit holds:** run `approve`. Then find the other line. If it is a habit of this plugin, run `remove` on it. If it is a memory note (a line of the project's `MEMORY.md` and the file it links to), change or delete that note so that it agrees, after the user confirms the new wording.
   - **The old line holds:** run `reject`.
   - **Both hold, each for its own case:** rewrite them so each names its case ("in commit messages…", "in chat replies…"), then `approve`.
   For a `proposal for skill` item: run `show`, show the user the exact change to that `SKILL.md`, and edit the file only after they say yes; then `reject` the item to clear it (nothing else carries it out). When it names skills of self-learn that repeat it, offer to `remove` them after the change. A skill from a plugin is replaced on every plugin update: propose the change to the plugin's source or its author instead of editing the cached file.
   Before the first `tidy` on a machine, run `tidy --dry-run` and show the user the list.
   For an `automatic check` item that the user wants: run `approve`, then turn the idea into a concrete check: a hook in the user's or project's Claude Code settings (for example a `PreToolUse` hook on `Bash` that blocks `git commit` until the tests ran), a test, a lint rule or a script. Show the user the exact text and where it goes, and add it only after they say yes. The plugin never adds hooks by itself. Do not rewrite the habit or skill text for it: the text was clear and ignored.
4. **Report** the line the program prints.
5. **After a skill is removed or archived, check the skills that are left.** Another skill may still describe the way of working the removed one stood for, in its own words and without naming it. Read the `SKILL.md` of every remaining skill from the list. Tell the user each line or step that relies on the removed skill or on its approach, with the file and line number, and what it would say instead. Change those lines only after the user says so.

## Rules

- Change nothing until the user says which item and what to do with it.
- To change the text of a skill, edit its `SKILL.md` directly. To change the text of a saved habit of one project, edit both places it lives in: its line in the project's `MEMORY.md` and the `habit-*.md` note that line links to. For a habit of all projects, edit its line in `~/.claude/rules/habits.md`.
- `runs` prints the cost Claude Code reported for each model run, at list prices. For a user with a subscription, call it usage, not money spent.
- The `ALSO IN CLAUDE MEMORY` lines are shown so the user sees every standing preference in one place. Say they come from Claude's memory, not from self-learn. To change or remove one, edit the memory files directly, and only when the user asks.
- Only skills written by self-learn are listed. The user's own skills and plugin skills are counted but not listed, and are never changed by these commands.
