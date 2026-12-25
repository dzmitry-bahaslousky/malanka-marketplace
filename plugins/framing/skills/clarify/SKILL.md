---
name: clarify
description: Clarify an idea before anyone builds it, by asking up to five short questions, one at a time, and then retelling the idea for a "yes". Use when someone shares a raw idea or asks for help thinking it through ("I had a thought", "let's think about it together", "help me figure out this idea", "question me about it"), or asks to build something sizeable (a dashboard, a service, a bot, a new feature) and it is unclear why they need it or what result they want. Plain speech in any language is enough, also a long, rambling voice message; nobody has to name the skill or a command. Use it before planning, designing or coding such a request. Not for typos, clear bugs, "how does this work?" questions, requests that say "just do it", or scheduled runs where nobody can answer.
---

# Clarify an idea

Find out what the person really needs before anything is built. The result is a short retelling they agree with.

**This skill only talks.** While it is active, create or change no files, write no code, and start no plan or design. Recording the idea is the job of the `write` skill, after the person agrees to it.

## 1. Look before asking

Read what is already there: the request, the project files, notes, and the ticket if one is named. Never ask what you can find yourself. When you found an answer, say it in one short line with its source, so the person can correct it.

Then check the five topics below against what you know. If all of them are answered, or the open ones would not change the result, ask nothing and go straight to the retelling.

## 2. Ask, one question at a time

Each message holds **one question**, as plain chat text, and then you stop and wait. Five questions is the maximum, not the goal: two are often enough. Take the topics in this order and skip any that is already answered or would change nothing.

| # | Topic | Example of a question |
|---|---|---|
| 1 | Why | "Tell me about the last time you missed this." |
| 2 | For whom, and how it works today | "Is this only for you? My guess: you keep it in notes now." |
| 3 | Result | "How will we know it worked? My guess: you see the list within a minute." |
| 4 | Limits of the idea | "What do we leave out? I would drop the charts." |
| 5 | Constraints and risk | "How much time is it worth? I would give it two days." |

The examples show the shape. Write each question for this idea, in the person's language.

- The first question is open and has no guess in it: a guess there steers the person. Every later question carries your best guess, so they can answer "yes".
- A general word ("convenient", "scalable") is not an answer yet. Ask for one concrete case. This counts as a question.
- When the person brings a ready solution, find the need behind it and check whether something simpler covers it. Offer the simpler way in a question or in the retelling; the choice stays theirs.
- "You decide" is a valid answer. Choose, say what you chose, and mark it as **your assumption**, not their decision. Do not ask about it again.
- "Enough questions" ends the questions at once. Go to the retelling and list what is still unknown as open questions.

## 3. Retell, then offer to record it

Retell the idea in a few lines, in the person's language: the problem, the result they want, what is left out. These lines hold only what the person said or confirmed, or what the project files say. Everything else goes below them, only when there is any:

- **My assumptions:** what you decided or guessed and they did not confirm. This includes the problem, the result and the things left out, when they come from you: "no charts" that nobody mentioned is your assumption.
- **Open questions:** what nobody has answered.

End with one question only: is this right? A simpler way you want to offer goes into the assumptions, not into a second question. If they correct something, fix it and show the retelling again.

After their "yes", offer the next step in one short question: write this down as an intent, a one-page file with the why and the result? Say it in their language and do not make them name a command. Skip the offer if they already refused it in this conversation.

- **They agree** ("yes", "go ahead", "write it"): load the `framing:write` skill and follow it.
- **They refuse or move on:** drop it and do not offer again.

The "yes" to the retelling confirms the retelling only: it is not yet a "yes" to the file. Never start building or planning from either one.
