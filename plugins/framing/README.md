# framing

Frame an idea before anyone builds it: why it is needed, what should come out, what is left out. Two skills that work apart from each other.

```bash
/plugin install framing@malanka-marketplace
```

## Skills

| Skill | What it does | When it runs |
|---|---|---|
| `clarify` | Asks up to five questions, one at a time, then retells the idea and waits for your "yes". Writes nothing | `/framing:clarify`, "help me figure out this idea", or by itself when you ask for something sizeable and the why or the result is unclear |
| `write` | Records the idea as a one-page `intent.md`, or updates the one that exists. Asks nothing | Only when you ask: `/framing:write`, "record the idea in intent" |

### `clarify`

It reads the project, the notes and the ticket first, and asks only what it cannot find there. The topics, in order: why, for whom and how it works today, the result, what is left out, constraints and risk.

- "You decide" is a valid answer. The choice is then marked as Claude's assumption, not as your decision.
- "Enough questions" ends it. What is still unknown is listed as open questions.
- After your "yes" it stops. It does not start building.

It stays out of typos, clear bugs, "how does this work?" and "just do it".

### `write`

It takes this conversation, a ticket, a note or any text. What the source does not say goes into the open questions of the file instead of being made up. The file goes where your project keeps such files, or to `intent/<short-name>.md`. It does not commit.

The [template](skills/write/references/template.md) has eight sections. Four are always there: the problem, the wanted result, what is left out, open questions. Empty ones are removed.

## Testing the skills

`test/scenarios/` holds ten short conversations, six for `clarify` and four for `write`, each with what Claude should do, on invented projects. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
