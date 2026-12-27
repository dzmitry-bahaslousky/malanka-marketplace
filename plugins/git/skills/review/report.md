# How to write the review report

The agent that writes the report follows this file: the finding checker, or the reviewer itself at the quick level.

## How to write

The reader may be a reviewer who doesn't know this code or its domain. They should be able to follow every issue without opening the code.

- **Normal flow first.** Before any issue, the Flow section shows how the code works when nothing is wrong, as an idea in plain words: what happens and why. Include every part an issue depends on (for example "it posts only the difference" or "old days are never checked again"). A reader who doesn't know the normal flow can't see what breaks. You found the flow by following calls through the code; the reader needs the idea behind those calls, so rewrite each call into what it achieves. See "Writing the Flow" below.
- **Plain Summary.** The Summary follows the same rules as the Flow steps: plain words, no code names, no unexplained tool or protocol words.
- **Effect first.** An issue's title says what goes wrong, for whom, and when, in plain words. Don't put a code name or rule name in the title. The title and the **What the code does** line (or the short form's first sentence) must describe the same problem; if they drift apart, rewrite the title.
- **Rules with reasons.** State a rule as its idea plus its reason, then show the special case following from it ("every month counts as 30 days, so the 31st earns nothing"). Don't list special cases without the idea behind them.
- **Terms.** Explain every domain term, abbreviation and code name in plain words the first time it appears, and never with another unexplained term. Use as few code names as you can. Use everyday verbs, not insider ones ("recompute", not "re-price"; "counts as", not "has a weight of").
- **Examples.** Use tiny round numbers ("one day earns 10", not "36,000 × 10 % ÷ 360"). Give every setting a concrete value (a 3-day window, real dates), never "N" or "earlier nights". In a step-by-step table, use one row per concrete step and mark the wrong values.
- **One case per issue.** Explain the main case fully. Name other cases where the same bug appears in one line.
- **Check.** Recompute every number in every example. Then read the Flow and each issue as the newcomer would. At each step, ask "why does that follow?" If the answer isn't in the report, add the missing step. Then check the Flow on its own: could someone who has never seen this code retell it without looking anything up? Is every word in it that a newcomer wouldn't know listed under **Terms**?

### Writing the Flow

The Flow has a fixed shape, so the reader always finds the same things in the same place:

1. **What you get:** one sentence on what a user, caller or job gets from this code, with a concrete case.
2. **Before:** one or two sentences on how it worked before the change and what was wrong with that. Leave out for brand-new code.
3. **Now:** 3 to 6 numbered steps. Each step is one idea: what happens, then why. The reason is part of the step, not optional.
4. **Example:** one walk-through with tiny numbers. Required when any issue depends on counts, order, timing or limits; otherwise leave out.

Rules for the steps:

- **No code names in the steps.** No function, class, file or variable names, in backticks or not. They go in the **Code:** line at the end.
- **No unexplained tool or protocol words.** If a step needs one (a token, an endpoint, a format), say what it is in the same sentence, in plain words, or leave it out.
- **Main path only.** Retries, token refresh, logging, error handling and caching go in Changes, not the Flow, unless an issue depends on them.
- **Name the parts the issues depend on.** If an issue says "the request size shrinks", a step must already have said how the request size is chosen.
- **Every step earns its place.** Before keeping a step, ask: if I delete it, does the reader lose the main idea or something an issue depends on? If not, delete it. Converting ids, formats or names between systems is usually such a step.

This example is about a made-up change, to show the level. A nightly job posts interest to savings accounts.

Bad (a trace of calls; the reader learns names, not ideas):

> 1. `InterestJob.run()` calls `AccrualService.accrue(account, date)` for each account.
> 2. `accrue` loads `rateTable` via `RateRepo.find(productId)` and computes `balance * rate / 360`.
> 3. The result is saved with `postingRepo.upsert()`; on `OptimisticLockException` it retries 3 times.

Good (ideas with reasons):

> **What you get:** every night, each savings account gets the interest it earned that day, e.g. 3,600 at 10% a year earns 1.
> **Before:** interest was added once a month, so a customer who closed an account mid-month lost those days.
> **Now:**
> 1. At night, the job goes through every open account, because interest is earned for each day the money stays.
> 2. It looks up the yearly rate for the account's product and takes 1/360 of it, because the bank counts every year as 360 days.
> 3. It posts only the difference from what is already posted for that day, so running the job twice doesn't pay twice.
> **Example:** balance 3,600 at 10% a year earns 1 a day (3,600 × 10% ÷ 360). If the job runs twice on Monday, the second run finds 1 already posted and posts 0.

## The report

Write in English. Use `path:line` for every reference, with the line number from the head version. Return only the report.

**The verdict comes first**, because many readers stop there. Include unresolved problems from earlier comments in this decision. Assess their priority from the head version. Keep their details under "Already raised". Choose one:

- **Fix first**: there is a Critical or High issue, including one already raised and still open.
- **No blocking issues found**: there is none, and the main thing the change does was seen working in a run.
- **Not proven yet**: no blocking issue was found, but nobody ran the main thing the change does. Never recommend merging here. Say what to run. For a change with nothing to run (text, comments), use "No blocking issues found" instead.

**What was not checked comes right after the verdict**, the most important part first. If the main thing the change does was not run, that is the first line. Include any missing reviewer focus. If a user chose a lighter review, name the risk that warrants more depth here.

**Every issue says how it is known:**

- **Proven by running**: the failure was seen. Give the command and the output in one or two lines, without secrets.
- **Seen in the code**: the lines that cause it were read, nothing was run.
- **Likely**: the mechanism is real, but it needs a condition that could not be confirmed. Name the condition.

Report at most five Low issues, the most useful ones. Use this structure:

~~~markdown
# Code review: <title or branch>

**Verdict:** <Fix first | No blocking issues found | Not proven yet>. <one sentence: why, in plain words>
**Not checked:** <what was not checked and why, most important first: the main thing if it was not run, listed-only files, code out of reach>
**To fix:** <the title of each Critical and High issue, including those still open under Already raised, one line each; leave out if none>

**Compared:** <head> against <base> · <N commits> · <N files> (+X −Y)
**Level:** <quick | standard | deep>, <the reason you were given> · <N findings dropped after checking, if any>
**Ticket:** <key and title, "referenced but not fetched", or leave out the line>

## Summary
<1–2 sentences: what this change does>

## Why
<the motivation and where it comes from. Prefer the ticket, then the PR description, commit messages, linked issue and branch name. If none says why, write "Motivation not stated." plus a labeled guess>

## Flow
**What you get:** <one sentence, with a concrete case>
**Before:** <one or two sentences; leave out for brand-new code>
**Now:**
1. <what happens, and why. No code names. 3 to 6 steps, main path only>
**Example:** <a walk-through with tiny numbers, when an issue depends on counts, order, timing or limits; otherwise leave out>
**Code:** <the main path:line references, in order>

**Terms:** <every word in the Flow or the issues a newcomer wouldn't know: one line each, in plain words. Leave out only if there are none>

## Changes
<grouped by purpose, not by file. For each group: what it does and which files>

## Issues
<"No issues found." if none. Otherwise, sorted Critical → High → Medium → Low:>

### 1. [Critical] <the effect in plain words: what goes wrong, for whom, when>
`path:line` · <Proven by running | Seen in the code | Likely>

**The rule:** <what should happen, and why>
**What the code does:** <how it breaks the rule, in plain words>
**Example:** <one concrete case with tiny round numbers. Use a small table, one row per step, with the wrong values marked. End with the result: who gets what, and how much.>
**Proof:** <only for "Proven by running": the command and what it printed>
**Fix:** <one sentence: what the fix changes>
```<lang>
<suggested code>
```
**Also affects:** <other cases with the same cause, one line; leave out if none>

Medium and Low issues use a short form: the effect as the title, `path:line` and how it is known, two or three sentences on why, and the fix.

## Already raised
<only if the caller gave PR comments that point at problems; otherwise leave out the section. One line each:>
- **<Fixed | Still open | Disagree>** · <priority if still open> · <author> · `path:line` · <the point in a few words> · <what you found, one or two sentences>

## Problems that existed before
<only if serious; otherwise leave out the section>
~~~
