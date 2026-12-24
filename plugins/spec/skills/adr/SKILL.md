---
name: adr
description: Record a project decision as an ADR (architecture decision record) in the project's own template, or in a short or detailed one, after comparing real options; also accept, replace or review an existing one. Use only when the person directly asks for it, in any language ("record this decision", "write an ADR about the message queue", "which stack should we take? record it", "we changed our mind about the shared folder, record it", "check this ADR"), or types /spec:adr. It creates files, so never load it on your own initiative, not for a plain "which is better?", and not because a choice was just made. Not for how one task or feature should work (that is write), nor for code.
---

# Record a decision

An ADR keeps one decision and its reason, so that later nobody has to accept it blindly or change it blindly. The rules below are always the same. The form belongs to the project.

**This skill writes text, not code.** It asks nothing: what is unknown is written down as unknown.

## 1. Is it worth an ADR?

Yes, if the choice is **expensive to change and later work depends on it**: the stack, where data lives, an outside service, a rule for the whole system. It does not have to be about architecture; choosing a supplier or a way of working counts too.

For a choice that is easy to undo, say in one or two sentences that an ADR adds nothing, and stop. If the person still wants it, write it.

One ADR holds one decision. If the request has several, write the one the others depend on and name the rest in the answer.

## 2. Collect

- The request, the conversation, the files it names, and the parts of the project the decision touches.
- All existing decisions. Look in `decisions/`, `docs/decisions/`, `docs/adr/`, `doc/adr/`, `adr/` and wherever the project's instructions point. An accepted decision binds the new one: if they conflict, say so, do not ignore it.

## 3. Choose the form

Take the first that exists:

1. A template or an example the person named or pasted. From an example take the form, never its facts.
2. A template file in the project, for example `template.md` or `0000-template.md` in the folder with decisions.
3. The form of the project's existing ADRs: sections and their order, header fields, status words, numbering, file names. If they differ, follow the newest.
4. One of the forms here. Say in the answer which one you took and why.
   - `references/short.md` is the default.
   - `references/detailed.md` when at least two are true: there are many requirements or requirements with numbers; undoing the choice would cost months; several people or teams have to approve it.

With forms 1 to 3, keep every section, also one you cannot fill: write there what is missing and who could know it. Do not add sections of your own. If the form has no place for the options or the drawbacks, put them into the section closest in meaning.

**The same question again?** If a `proposed` ADR about it exists, update that file and keep its number. When the person wants it in depth, move it to the detailed form. A new file is only for a new decision or for replacing an accepted one.

New files go where the project's decisions are, otherwise to `decisions/<NNNN>-<choice>.md`. Take the next free number and never reuse one. Do not create a template file in the project unless asked.

## 4. Write it

- **Real options.** Two or three that could work here, each with what it costs. "Change nothing" is often one of them. No option invented only to lose.
- **Drawbacks of the chosen option too.** A record with only advantages is not finished.
- **Reasons come from the situation:** requirements, people, time, money. "Popular" or "modern" is not a reason. Where requirements have numbers, refer to them (`FR-2`, `NFR-1`), and say which ones the choice meets only with extra work, or not at all.
- **When to look at it again:** a sign one can notice, with a threshold if there is one.
- **Keep the person's words apart from yours.** Mark requirements, numbers and thresholds that you added with *(proposed)*. If the whole section is yours, say it once at its top.
- **Facts about products** go stale. Give a link only if you opened it. Mark what you did not check and the choice depends on.
- **Names** of authors and approvers come from the person or the project's documents, not from the git settings. Otherwise leave the field as `to fill in`.
- **Length** follows the form: about a page for the short one. The detailed one is as long as its requirements need. An ADR is not the design: keep what decides between the options or follows from the choice, and leave how to build it to a spec. Leave out sections marked optional when they would be empty.

## 5. Status

The person decides, you propose.

- A new ADR is `proposed` until the person clearly chooses. "You decide" leaves it `proposed`, marked as your choice. A decision the person has already made and asks to record is `accepted`.
- If the project has its own status words, use the ones that mean the same, for example `IN REVIEW`. A separate approval field changes only when the person says who approved.
- When the person says yes, change the status, the date if it means the last change, and the wording that still calls the choice a recommendation. Nothing else, and no second file.
- **Never rewrite or delete an accepted decision.** When it changes, write a new one that says what changed and links to the old one. In the old file change only the status, to `superseded by <number>`.

## 6. Review an ADR

When the person asks to check one, answer in the chat and do not edit the file. Look for, in this order:

1. The record contradicts itself, for example the reason claims what the constraints deny, or it contradicts another accepted decision.
2. A requirement that the chosen option does not cover, with no word about it.
3. An option invented to lose, or only one option.
4. Hidden drawbacks, or reasons that are only praise.
5. No sign for when to look at it again, or no approval where the form asks for one.

Quote the place, say why it matters and what to write instead. Most harmful first. Leave out taste, and say it when the record is fine. Say which facts about products you did not check.

## 7. Report

Give the path, the form and why, the choice in one sentence, then what waits for the person: a "yes", facts to check, fields to fill in. Do not commit, and do not start coding.

Write in the language of the request; an existing file or template keeps its language. When a form from `references/` is translated, keep the status words in English.
