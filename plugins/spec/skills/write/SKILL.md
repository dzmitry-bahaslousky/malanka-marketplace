---
name: write
description: Write a one-page spec that says how one task or feature should work before it is coded, or update a spec that is still open. Use only when the person directly asks for it, in any language ("write a spec for this", "update the spec"), or types /spec:write. It creates files, so never load it on your own initiative, not even when a task looks big or an intent.md has just been written. Not for recording, accepting or replacing a decision (that is adr), the idea itself (why and what for), implementation plans, API contracts, or code.
---

# Write a spec

A spec is the agreement on how **one task** will work. The person corrects it while a change costs one line of text, and later the result is checked against it. It is not a description of the whole project.

```
spec/<task>.md                 how one task works; one file per task
decisions/<NNNN>-<choice>.md   a costly choice and its reason; written by the rules of the adr skill
```

**This skill writes text, not code, and asks nothing.** What nobody decided becomes a proposal or an open question in the file.

## 1. Is a spec needed?

For a typo, a clear bug, or a change with one obvious way to do it, say in one or two sentences that a spec would add nothing, and stop without writing a file. Offer to do the task itself. If the person then still wants a spec, write it.

If the request is only about a decision, use the `adr` skill instead and stop here.

## 2. Collect

- Take the intent file, the ticket, the conversation or plain text. None of them is required.
- Read the project files the task touches, the existing `spec/` files on the same subject, and all of `decisions/`. An accepted decision binds the new spec. If the task contradicts one, say so and propose a new decision; do not quietly ignore the old one.
- The project's own place and form for specs and decisions win over the ones here, for example `docs/adr/`.

## 3. Cut to one task

A spec covers what can be built and checked in one go. When the idea is bigger (several user groups, several systems, "a platform for ..."), choose **the first small piece**: the one that tests the riskiest or the most central part of the idea and can be tried without the rest. Write the spec for that piece only. In the answer, name the piece, why it comes first, and the likely next pieces in one line each. Do not create files for them.

## 4. Write the spec

Outside Claude Code, for example in Codex, `CLAUDE_PLUGIN_ROOT` is not filled in: use the folder two levels above this skill's folder instead.

Fill in `references/spec.md`. Name the file after the task; when there is an intent file, use the same name if the spec covers all of it.

- **One page,** about 50 lines at most. Cut words, then details that the code will show anyway.
- **Behaviour, not implementation:** what a person or another system sees, including what happens on failure and in the edge cases that matter. No file lists, function names or work steps.
- **One worked example** with concrete input and output, which can be checked by hand or turned into a test. Recompute its numbers. Example values are made up; say so where they could be taken for a requirement.
- **Keep the person's words apart from yours.** Mark every rule, number and exclusion that you added with *(proposed)*. If nearly the whole section is yours, say it once at the top of the section instead. No unmarked guesses, and nothing the person never said is presented as theirs.
- What needs the person's decision goes into the open questions, one line each: the question, what depends on the answer, and a proposed answer with its ground. Where you have no ground (law, money, facts only others know), name who can answer instead of guessing. A proposal here decides nothing: the question stays open until the person answers.
- Link the API contract, the mock-up and the decisions instead of repeating them. When there is no such file and the task needs one, describe that part in a few lines.

Before you finish, reread the rules and add what is missing: how much one person can take or create, what the person sees when there is nothing to show, and what happens when a message or another service fails.

Status: `draft` at first, `agreed` when the person says yes to it, `done` when they say the task is finished.

## 5. Record decisions

A choice gets its own file only if it is **expensive to change and later tasks depend on it**: the stack, where data lives, who holds the money. One or two per spec is normal, none is fine. Everything else stays in the spec.

Before writing one, read `${CLAUDE_PLUGIN_ROOT}/skills/adr/SKILL.md` and follow its sections 2 to 5: they set the place, the form, the options and the status. Two things are different here:

- Without a form of the project, always take the short one. The person can ask for a detailed ADR later.
- The status stays `proposed`, unless the person has already made this choice in their own words.

Link the decision from the spec.

## 6. New task or the same one?

| The spec on this subject is | Do |
|---|---|
| `draft` or `agreed`, and the request is about the same task | Update that file. Change what the new information touches, and keep the rest word for word |
| `done`, or the request is a new feature | Write a new file. Leave the old one exactly as it is: it is history. Link to it if it helps |

A changed decision does not change finished specs.

## 7. Report

Give the paths, then only what the person should look at: the proposals most likely to be wrong, decisions that wait for a "yes", and open questions that block the work. For an update, list what changed. Do not commit, and do not start coding.

Write files in the language of the request, or of the intent file if there is one; an existing file keeps its language. The templates are English: translate headings and field names when needed, and keep the status words in English.
