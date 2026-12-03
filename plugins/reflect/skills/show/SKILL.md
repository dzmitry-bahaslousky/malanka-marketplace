---
name: show
description: Show what the reflect plugin has learned — the habits it counted or saved and the skills it wrote — and remove, approve or widen them. Use when the user types /reflect:show, asks what Claude has learned, wants to delete a learned habit or skill, or wants to approve learned items that wait for an answer.
---

# Show what was learned

The reflect plugin reviews each session after it closes. It saves habits (preferences the user repeated) and writes skills (how a recurring task is done). This skill shows them and changes them on request.

## Steps

1. **List everything:**

   ```bash
   CLAUDE_PLUGIN_DATA="${CLAUDE_PLUGIN_DATA}" node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" list
   ```

   The output has up to three parts:
   - `HABITS`: an id such as `H3`, where the habit is active (`all projects`, `project <name>`, or `counting` when it was seen too few times to be saved yet), and its text.
   - `SKILLS`: the name, where it is active, the dates, the description and the file.
   - `WAITING FOR AN ANSWER`: items the user has to approve. Most appear only when the "Ask before saving" setting is on. An `archive skill` item always waits: a later session showed that skill to be no longer needed, and the line says why.
2. **Tell the user** what is there, grouped the same way, in a few lines. Put the waiting items first when there are any. Do not print file paths unless asked.
3. **Do what the user asks**, with the same program:

   | The user wants to | Command |
   |---|---|
   | see a waiting item in full | `show P2` |
   | save a waiting item, or archive the skill an `archive skill` item names | `approve P2`, or `approve all` |
   | drop a waiting item | `reject P2`, or `reject all` |
   | remove a habit | `remove H3` |
   | remove a skill | `remove <skill-name>` (moves it to the plugin's archive; nothing is deleted) |
   | make a habit or skill apply to every project | `global H3` or `global <skill-name>` |

   For a waiting skill, run `show` and let the user read the draft before they decide.
4. **Report** the line the program prints.
5. **After a skill is removed or archived, check the skills that are left.** Another skill may still describe the way of working the removed one stood for, in its own words and without naming it. Read the `SKILL.md` of every remaining skill from the list. Tell the user each line or step that relies on the removed skill or on its approach, with the file and line number, and what it would say instead. Change those lines only after the user says so.

## Rules

- Change nothing until the user says which item and what to do with it.
- To change the text of a skill, edit its `SKILL.md` directly. To change the text of a saved habit, edit the line in the file it lives in: the project's `MEMORY.md`, or `~/.claude/rules/habits.md` for a habit of all projects.
- Only skills written by reflect are listed. The user's own skills are not shown here and are never changed by these commands.
