---
name: write
description: Record an idea as a one-page intent.md, or update the one that exists. Load it in two cases, in any language, typed or spoken, with no command needed. (1) The person asks to write the idea down ("write this up as an intent", "let's record this idea so it isn't lost", "update the intent") or agrees to your offer to do so. (2) An idea for something to build has been talked through, the why and the wanted result are now clear, and no intent file covers it - then only offer to record it and wait for a "yes". Do not load it for small fixes, plain questions, an idea that is still vague (that is clarify), or after the person refused the offer. Not for specs, plans, tickets, meeting notes or other documents.
---

# Write an intent

Turn what is already known about an idea into one page: why it is needed and what result it should bring, without the technical solution.

## Offer or write

- **They asked for it, or agreed to an offer:** write the file, following the steps below.
- **Nobody asked yet, but the idea has become clear:** answer what they said first, then end with one short question: write this down as an intent, a one-page file with the why and the result? Create nothing until they say "yes". One offer per idea: after a "no", or when they move on, do not raise it again.

**While writing, ask nothing.** Work from what you have. A gap goes into the open questions of the file, never into a question to the person and never into an invented answer.

## Steps

1. **Collect the source.** Use what the person points at: this conversation, a ticket, a note, any text. A ticket is optional; if there is none, do not mention it as missing.
2. **Find the place.** Follow the project's own rule if it has one: its `CLAUDE.md`, its README, or a folder where such files already live. Otherwise use `intent/<short-name>.md` in the project root, with the name in kebab-case.
3. **Look for an existing file on this idea.** Search by meaning, not only by file name. If there is one, update that file and do not create a second one.
4. **Fill the template** from `references/template.md`.
5. **Save, then report** the path in one line. For an update, also list what changed, section by section. Do not commit.

## Filling the template

- Write in the language of the source. The template headings are English; translate them, the field names and the status when the source is in another language. An existing file keeps its own language and headings.
- **Four sections are always there:** the problem, the wanted result, what is left out, and the open questions. Remove any other section that has nothing in it. A small idea makes a small file.
- **Only what the source says.** Deadlines, numbers, names, people affected, success signs and exclusions that nobody stated are gaps. Put each important gap into the open questions; leave the invented value out, also as a "suggestion".
- When nobody said what is left out, write that it is not decided yet and add it to the open questions.
- What somebody guessed, or left to Claude ("you decide"), goes under assumptions and is marked as an assumption. It is not a decision.
- If the source names a technical solution, describe the need behind it as the result. Mention the solution as an idea in the constraints or assumptions, if it matters.
- The status is "draft" unless the person said the idea is accepted or rejected.
- The author is whoever proposed the idea, if the source or the conversation says who. The date is today's. Drop the author or source field when it is unknown.
- In "who can answer", name a person or role only if the source gives one; otherwise leave that part out.

## Updating

Change only what the new information touches, and keep the rest word for word. Move an answered question out of the open questions into its section. If new information contradicts the file, the newer statement wins, and the report names both the old and the new version.
