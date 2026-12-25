# framing

Frame an idea before anyone builds it: why it is needed, what should come out, what is left out. Two skills; each works without the other, and neither needs a command: plain speech is enough, typed or by voice, in any language.

```bash
/plugin install framing@malanka-marketplace
```

## Skills

| Skill | What it does | When it runs |
|---|---|---|
| `clarify` | Asks up to five questions, one at a time, then retells the idea and, after your "yes", offers to write it down. Writes nothing itself | `/framing:clarify`, "I had a thought, let's think about it", or by itself when you ask for something sizeable and the why or the result is unclear |
| `write` | Records the idea as a one-page `intent.md`, or updates the one that exists. Asks nothing while writing | `/framing:write`, "let's record this idea", or your "yes" when Claude offers it |

### `clarify`

It reads the project, the notes and the ticket first, and asks only what it cannot find there. The topics, in order: why, for whom and how it works today, the result, what is left out, constraints and risk.

- "You decide" is a valid answer. The choice is then marked as Claude's assumption, not as your decision.
- "Enough questions" ends it. What is still unknown is listed as open questions.
- After your "yes" it asks whether to write the idea down as an intent. If you agree, `write` does it. If not, it does not ask again. It does not start building.

It stays out of typos, clear bugs, "how does this work?" and "just do it".

### `write`

When an idea became clear in an ordinary conversation, without `clarify`, Claude offers to record it. No file appears until you agree, and after a "no" the offer is not repeated. Claude judges when an idea is clear, so the offer can come early or not at all.

It takes this conversation, a ticket, a note or any text. What the source does not say goes into the open questions of the file instead of being made up. The file goes where your project keeps such files, or to `intent/<short-name>.md`. It does not commit.

The [template](skills/write/references/template.md) has eight sections. Four are always there: the problem, the wanted result, what is left out, open questions. Empty ones are removed.

## Testing the skills

`test/scenarios/` holds thirteen short conversations, seven for `clarify` and six for `write`, each with what Claude should do, on invented projects. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
