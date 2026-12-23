# spec

Agree how one task should work before anyone codes it. A line of text is cheaper to correct than finished code.

```bash
/plugin install spec@malanka-marketplace
```

## Skill

### `write`

Runs only when you ask: `/spec:write`, "write a spec for this", "record this decision". It takes an intent file, a ticket, the conversation or plain text, and writes two kinds of files:

| File | Holds | Life |
|---|---|---|
| `spec/<task>.md` | how one task works: goal, behaviour, an example to check, what is not included, open questions | updated while the task is open, left alone once it is done |
| `decisions/<NNNN>-<choice>.md` | a choice that is expensive to change, with the options and the reason | never rewritten; a new decision replaces it, and the old one is marked as superseded |

- **One task, one file.** A new feature gets a new spec, so history is not overwritten. For a big idea it picks the first small piece and specifies only that.
- **Your words stay apart from its proposals.** What it added is marked *(proposed)*, and a decision is `accepted` only after you choose.
- **Not for small things.** For a typo or an obvious change it says that a spec is not needed.
- It asks no questions, does not commit and does not write code.

If your project already keeps specs or decisions somewhere, it uses that place.

It works alone. With `framing` it continues from `intent.md`; an API contract made with `api-design` is linked, not repeated.

## Testing the skill

`test/scenarios/` holds ten short tasks with what Claude should do, on invented projects. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.
