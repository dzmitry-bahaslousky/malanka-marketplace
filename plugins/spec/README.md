# spec

Agree how one task should work before anyone codes it. A line of text is cheaper to correct than finished code.

```bash
/plugin install spec@malanka-marketplace
```

## Skills

### `write`

Runs only when you ask: `/spec:write`, "write a spec for this". It takes an intent file, a ticket, the conversation or plain text, and writes two kinds of files:

| File | Holds | Life |
|---|---|---|
| `spec/<task>.md` | how one task works: goal, behaviour, an example to check, what is not included, open questions | updated while the task is open, left alone once it is done |
| `decisions/<NNNN>-<choice>.md` | a choice the task needs and that is expensive to change, by the rules of `adr` | proposed until you choose |

- **One task, one file.** A new feature gets a new spec, so history is not overwritten. For a big idea it picks the first small piece and specifies only that.
- **Your words stay apart from its proposals.** What it added is marked *(proposed)*.
- **Not for small things.** For a typo or an obvious change it says that a spec is not needed.
- It asks no questions, does not commit and does not write code.

If your project already keeps specs somewhere, it uses that place.

### `adr`

Runs only when you ask: `/spec:adr`, "write an ADR about the message queue", "record this decision", "we changed our mind, record it", "check this ADR". An ADR (architecture decision record) keeps one decision: what was chosen, from what, and why. It works without a spec.

The rules are always the same, the form is yours. It takes the first that exists:

1. a template or an example you name or paste;
2. a template file in the project, such as `docs/adr/template.md`;
3. the form of the ADRs the project already has;
4. its own [short](skills/adr/references/short.md) form, or the [detailed](skills/adr/references/detailed.md) one when there are many requirements, a change would cost months, or several people have to approve.

- **Real options, honest drawbacks.** Also those of the chosen option, and a sign for when to look at it again.
- **You decide.** A decision is `accepted` only after you choose, and approvers are never invented.
- **History stays.** An accepted decision is not rewritten: a new one replaces it, and the old one is marked as superseded.
- **Review** answers in the chat and changes nothing. It looks for contradictions, requirements nobody covered, options invented to lose and hidden drawbacks.
- **Not for small things,** and it does not commit or write code.

The rules draw on [adr.github.io](https://adr.github.io/), Michael Nygard's [original article](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) and [MADR](https://adr.github.io/madr/).

The plugin works alone. With `framing` it continues from `intent.md`; an API contract made with `api-design` is linked, not repeated.

## Testing the skills

`test/scenarios/` holds eighteen short tasks with what Claude should do, on invented projects. Run one with `test/run-scenario.sh <name>`, and add `--without` to compare with Claude without the plugin.

`evals/` holds three cases that grade themselves: a spec from an intent, a typo that needs no spec, and a code change where the skill must stay out. Run them after changing a skill, from this folder:

```bash
claude plugin eval . --scaffold --allow-tools Write Edit --ablation none --max-cost-usd 3 --no-publish
```

Each case runs three times, because Claude's answers vary. The runs count against your plan's limits or your API bill, about $1.10 at list prices. Leave out `--ablation none` to compare with Claude without the plugin, at about twice the cost.
