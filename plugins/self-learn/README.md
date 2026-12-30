# self-learn

Claude gets better with every session. After a session closes, the plugin reads it once and keeps two kinds of things for the next sessions:

- **Habits**: how you like Claude to work. Example: "Write commit messages in English".
- **Skills**: how a recurring task is done here. Example: "Tests fail with connection refused: run `make db-up` first, wait 5 seconds".

The idea comes from [Hermes Agent](https://hermes-agent.nousresearch.com/) and from the continuous-learning skill of [ECC](https://github.com/affaan-m/ecc). This is a smaller, separate implementation that saves everything in the places Claude Code already loads by itself.

## Install

```
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
/plugin install self-learn@malanka-marketplace
```

**Coming from `reflect`?** The plugin had that name before version 0.3.0. Uninstall `reflect` and install `self-learn`. On its first run the plugin copies the habits it counted and its other records from the old data folder. The skills and the saved habits stay where they are. Your settings are not copied: set them again in `/plugin`.

Install it for your user, not for one project: a habit is recognised across projects.

**It brings [skill-authoring](../skill-authoring) with it.** self-learn decides what is worth a skill; skill-authoring knows how a good skill is written. Claude Code installs both together and keeps skill-authoring on as long as self-learn needs it. Codex does not know dependencies: install it there yourself with `codex plugin add skill-authoring@malanka-marketplace`. Without it self-learn still works, by its own rules alone.

## How it works

The plugin uses hooks, small programs that Claude Code runs by itself when something happens.

![When a session closes, a background review reads only its new part. Haiku finds habits and skill ideas. A habit is saved once seen in two sessions of a project or in two projects. A skill is written by Opus into the project, moves to the global folder when a second project needs it, and is archived after 30 days unused. After a later session uses a skill, Opus checks whether it helped: the skill is kept, rewritten, or archived once it did not help twice.](docs/review.svg)

1. **A session closes.** A review starts in the background, so closing is not delayed.
2. **The review reads only what is new.** It remembers how far it read each session. A session that is continued and closed again is read from that point.
3. **A small model (Haiku) looks for habits and decides whether a skill is worth writing.** One run per 60,000 characters of conversation, about 10 seconds.
4. **A strong model (Opus) writes the skill**, only when Haiku found one.
5. **Haiku also says which existing skills the session made outdated.** Opus rewrites a skill whose steps are now partly wrong. A skill that is no longer needed at all waits for your approval before it is archived.
6. **Opus checks every skill of this plugin that the session used.** Did it help, and what was unclear? The skill stays, is rewritten, or is archived. See [Checking skills](#checking-skills).
7. **Everything else is saved without a question.** Only two things wait for your answer: archiving a skill that is no longer needed, and a habit that says the opposite of a line already saved. Two more kinds wait quietly in `/self-learn:manage`: an automatic check (see below) and a proposal for a skill the plugin did not write.
8. **Once a week, the review ends with a tidy-up** that merges the plugin's twin skills into one skill per tool. See [Weekly tidy-up](#weekly-tidy-up).

A session with fewer than 3 new requests is not reviewed: a quick question rarely teaches anything. There are two exceptions. One is a session that used a skill of this plugin: that use is what tells whether the skill works. The other is a session where Claude called tools 20 times or more. One request that took an hour of work is where a working way is found, so it is reviewed. Short scheduled jobs stay below that number.

| When | What the plugin does | Cost |
|---|---|---|
| A session closes | Starts the review in the background | One Haiku run per reviewed session; one Opus run for each skill written, rewritten or checked |
| A review ends, at most once a week | The tidy-up: merges twin skills of the plugin | One Haiku run to group the skills; one Opus run per group of 2 or more twins, and per skill over 6,000 characters |
| A new session starts | Archives skills nobody used for 30 days. Reviews up to 3 sessions of this project that closed without a review (the terminal was killed) | Nothing when there is nothing to catch up on: only file sizes are compared |
| Claude uses a skill | Notes the date, if the skill was written by this plugin | A few hundredths of a second |

Sessions from before the install are never reviewed.

### Habits

A correction is counted first and saved later. One request ("skip the tests this time") must not become a permanent rule. A rule you called lasting yourself ("always", "never", "from now on") is saved at once: after Claude starts to follow it you have no reason to say it again, so waiting for a repeat would lose it.

| The habit was seen in | It is saved to | Loaded in |
|---|---|---|
| 1 session, as a correction | nowhere yet | — |
| 1 session, as a lasting rule | a note in that project's Claude memory | that project |
| 2 sessions of one project | a note in that project's Claude memory | that project |
| 2 different projects | one line in `~/.claude/rules/habits.md` | every project |

Example: you say "commit messages in English" in project `shop` on Monday and in project `blog` on Wednesday. Two projects, so the line goes to `habits.md`, and a new project `docs` starts with it.

A habit in the project memory is written the way Claude Code writes its own notes, so the memory keeps one style and Claude can read and edit the habit like any other note:

```
~/.claude/projects/<project>/memory/
  MEMORY.md                  - [Commit language](habit-commit-language.md) — Write commit messages in English
  habit-commit-language.md   the note: the habit, why it is there, how to apply it
```

The line in `MEMORY.md` carries the whole habit, because that list is what Claude Code loads at every start. The note file is read only when Claude looks it up.

Haiku takes habits only from what you typed, never from Claude's text or from tool output. It is shown what the memory already holds and does not add it again. For each note it sees the line in `MEMORY.md` and the first 400 characters of the note itself, so it judges by what the note says, not by its title.

**No two lines that disagree.** Claude Code writes its own notes into the same memory. When a new habit says the opposite of one of those notes, or of another habit ("commit messages in English" against a note that says Russian), saving it would leave Claude with both. Such a habit is never saved by itself: it waits, next to the line it disagrees with, until you say which one holds. You do not have to remember to look: the next session in that project starts with a note to Claude about the two lines, and Claude tells you it does not know which one to follow and asks. `/self-learn:manage` shows the same item. The plugin does not change the other line. It was written by Claude or by you, so Claude edits it in the session after you decide.

"Project" means what it means for Claude Code's memory: the git repository when you start inside one, otherwise the folder you start in.

### Skills

A skill is written only when all four are true:

1. An attempt failed before the working way was found, **or** you explained how to do it.
2. The working way is confirmed: a command or test passed, or you said it works.
3. The knowledge is not in the code already. A bug fix lives in the code and needs no skill.
4. The same kind of task will come up again.

A skill is an ordinary Claude Code skill, so Claude Code lists it and reads its full text when a task fits:

```
<project>/.claude/skills/run-tests-db/
  SKILL.md    when to use, steps, pitfalls, how to verify
  .learned    the mark "written by self-learn": dates, projects, proof, checks
```

**Before anything is saved, Haiku asks four questions** about each habit and skill: would it help in another project, in another task, does it name something that was missing, and are there signs it will come up again? When the answer is mostly "no", nothing is saved.

**Every skill follows the same few rules**, which Opus is given each time it writes one: it starts with a check before the work (does this skill fit the case?), it holds only what changes what Claude does, each step can be checked, "How to verify" names a concrete command, and a rewrite cleans the skill up instead of only adding to it. A skill's body stays under 6,000 characters; one over 8,000 is not saved.

**The rules and the check of skill-authoring.** Opus also gets that plugin's guide for wording a description, leaving out what Claude knows, and being strict only where a mistake is costly. The rules of this plugin come first where the two differ. Then the script of skill-authoring checks the text: a tag such as `<PLUGIN>` in the description or a link that leads nowhere goes back to Opus once, which costs one more run. What is still wrong after that is saved anyway, so that nothing learned is lost. `/self-learn:learn` uses the same guide and shows what the check found. Merging and shortening skills in the weekly tidy-up do not use them: their job is to lose nothing.

**Short main file, details on demand.** `SKILL.md` is loaded in full on every use, so it holds what most uses need. A case that only some uses need (one kind of attachment, a fallback tool, a long script, a rare error) goes into a reference file, `references/<topic>.md` in the skill's folder. `SKILL.md` says when to read it, and Claude opens it only then. A skill has at most 8 reference files of up to 8,000 characters each. A rewrite returns only the files it changes; the others stay. A file the text forgets to name gets a line under `## Reference files`, so none is out of reach. Before 0.9.0 everything had to fit into one file, and large groups of twins could not be merged.

**One skill per tool or system, not one per error.** Google Chat, GitLab merge requests, Gradle, one deploy flow: each gets one skill. A new error with the same tool becomes a new `### <error message>` section under `## Errors` in that skill, and the error message is added to its description, so the skill is still found when that error appears. Before 0.7.0 the plugin wrote a skill per error, and one machine collected four Google Chat skills, four Gradle skills and three GitLab ones; the [weekly tidy-up](#weekly-tidy-up) merges such twins.

**Skills the plugin did not write are seen, never changed.** The review is shown every skill a session can load, not only the plugin's own: your skills in `~/.claude/skills` and in the project's `.claude/skills` (also those of the folders above the one the session runs in, up to the repository root), the managed skills of your organisation, and the skills of every installed plugin that is turned on (named `<plugin>:<skill>`). Those without a `.learned` file are marked "not ours". The review never writes a second skill that does the job of one of them. When a session found something new for such a skill, it adds a proposal instead: `/self-learn:manage` shows it with the file to change, and Claude edits the file only after you say yes. A plugin's skill is replaced on every plugin update, so for it the proposal says to change the plugin's source.

**The `.learned` file** is JSON. Its fields:

| Field | What it holds |
|---|---|
| `plugin` | always `"self-learn"`: the mark that the plugin wrote this skill |
| `created`, `updated`, `lastUsed` | times in milliseconds |
| `uses` | how often the skill was used |
| `projects` | the projects that needed the skill |
| `verified` | one line: the command or test that passed when the skill was written, such as `"make test passed (48 tests)"`, or `"not verified"`. A rewrite that names no new proof keeps the old line |
| `checks` | the last 10 checks after a use: verdict, action, reason, what was unclear, what to simplify |
| `violations` | the sessions (the last 10) in which Claude broke a step of the skill, with what it did instead |
| `enforceAsked` | when an automatic check was offered for the skill (see below) |
| `savedIn`, `byHand` | set by `/self-learn:learn`: the session that saved it |
| `formerNames` | the names the skill had before a rename or a merge |
| `merged` | set by the tidy-up: when, which skills went into this one, and the archive folder that holds them |
| `trimmed` | when the tidy-up shortened the skill |

- **Written for the kind of task, not the one case.** A session uploads one plugin and restarts the one service that loads it; the skill says "upload <PLUGIN>" and "restart the service that loads <PLUGIN>", says how to find those, and gives the session's values once as an example. The next plugin then uses the same skill, which is updated rather than copied.
- **Update before create.** Haiku is shown the existing skills. When a session adds a detail or a new error to one, Opus rewrites that skill; it does not write a second one.
- **Outdated skills are fixed too.** A session can find a newer way that makes an existing skill wrong: say a new skill searches the log store, which keeps the logs of restarted pods, while an older skill still tells Claude to save pod logs by hand. Haiku names the older skill. When only some steps are wrong, Opus rewrites them. When the whole skill is no longer needed, archiving it waits for your approval in `/self-learn:manage`, because a wrong guess would take away a working skill without you noticing. Only skills of self-learn that the current project can see are touched.
- **Project first, then global.** A skill starts in the project. When a session in a second project needs the same one, it moves to `~/.claude/skills/` and every project sees it.
- **Tool skills are global from the start.** A skill about a tool that is the same in every project (Claude Code and its plugins, a chat or ticket tool, git, the shell) and that needs nothing of the project is written to `~/.claude/skills/` at once. Haiku decides, and answers "project" when unsure.
- **A skill can get a new name.** An update can make a skill cover more than its name says: a skill for one chat tool's oversized answers grows to cover every tool's. Opus then gives it a fitting name. The folder is renamed, the count of uses is kept, and the old name is noted in `.learned`.
- **Hidden from git.** A project skill is added to the local exclude list of that working copy (`.git/info/exclude`), so it does not land in a commit by accident. Remove the line if you want to share the skill with your team.
- **Archive.** A skill that was not used or updated for 30 days moves to the plugin's `archive` folder. Claude no longer sees it; move the folder back to restore it.
- **Your own skills are safe.** Only a folder that holds a `.learned` file is ever changed, moved, merged or archived. Delete that file to take a skill over.

### Checking skills

A new skill is a guess: one session found a way, and the plugin bets it will help again. Each later use of the skill tests that guess, so every skill goes through three stages:

1. **Guess.** Haiku decides a skill is worth having and Opus writes it (above).
2. **Use.** Claude uses the skill in a later session. The plugin notes the date and the count of uses.
3. **Check.** After that session closes, Opus reads the skill, the part of the conversation around its use, and the earlier checks of the skill. It judges like a reviewer, not by fixed rules: did the skill help, did Claude have to leave its steps, did you correct what was done? And even when it helped: what was unclear, which step had to be guessed?

The check ends in one of three ways:

- **Kept.** It helped and nothing shows how to make it clearer.
- **Rewritten.** A step was wrong or unclear and the session shows what is right. Opus rewrites the skill at once: the right way is known, there is nothing to wait for.
- **Made simpler.** The check also asks what to take out: a step that was never needed, a step Claude skips every time while the task still works, or two rules that say opposite things. Then the skill is rewritten without them, even when it helped.
- **Archived, without a question.** The skill did not help, and nothing shows how to fix it. One failure is often bad luck (the task was another one, a server was down), so this happens only when the skill did not help in at least 2 checks. After the first failure it is kept or rewritten.

Example: `run-e2e-tests` says "run `make e2e`". On Monday it works: checked, helped, kept. On Tuesday Claude has to guess the port: helped in part, Opus adds the port. On Wednesday and Friday `make e2e` no longer exists and nothing better is found: did not help twice, so the skill is archived.

Each check is kept in the skill's `.learned` file (the last 10), so the next check sees the history. `/self-learn:manage` shows how often each skill helped and what its last check said. An archived skill is in the plugin's `archive` folder; move it back to restore it. A skill saved with `/self-learn:learn` is not checked in the session that saved it.

### Weekly tidy-up

At most once a week, at the end of a normal review, the plugin tidies its own skills:

1. **Group.** Haiku is shown every skill in reach (the plugin's own and the others, marked) and groups them by tool or system. One cheap run. When the plugin has fewer than 2 skills, nothing runs. A skill the plugin did not write joins a group only when it does the same job with the tool: a style guide for chat messages or a meeting-prep process that reads a chat is not a twin of the Google Chat how-tos, so it gets no proposal.
2. **Merge.** For every group with 2 or more of the plugin's skills in one folder, Opus writes one skill named after the tool (`google-chat`); see [Names](#names-never-shadow-another-skill) for a name that is taken. It keeps every working step and every error message, each error as its own section; the description names the errors and ends with the old names (`Was: google-chat-send-message-no-threads, ...`), so a session that looks for an old name or error still finds it. Rare cases go into reference files. When two skills say opposite things, the one with a proof is kept. A merged text that drops more than a tenth of the old commands, counted over the main file and its reference files, is not saved.
3. **Archive first.** Before the merged skill is written, the old folders move together into one folder in the plugin's archive (`archive/merged-<name>-<date>-<n>/`). A line in `tidy-log.jsonl` says what went into what, when, and where the old folders are. `undo-merge <name>` in `/self-learn:manage` brings them back.
   **Links follow.** A skill of the plugin that says "skill `old-name`" then names the merged skill; `undo-merge` puts the old name back. A `CLAUDE.md` or a hand-made skill that names an old one is never changed: the report line names the file.
4. **Shorten.** A skill of the plugin longer than 6,000 characters is shortened by Opus: repeats go, and rare cases move into reference files. The main file and the reference files together must keep every command, or nothing is saved. The old text is copied to the archive first.
5. **Report.** One line, such as `tidy-up: merged 4 Google Chat skills into google-chat; merged 3 Gradle skills into gradle`, shown under `TIDY-UP` in `/self-learn:manage` and under `TIDY-UPS` in `runs`.

A merge or a shortening that failed twice is left alone for 30 days: the same texts would most likely fail again, and every try costs a model run. `tidy --dry-run` says so, and `tidy` on request tries it anyway.

What it never does:

- **Merge or edit a skill the plugin did not write.** When such a skill is in a group (your `build-catalog` next to the plugin's `build-catalog-print-edition-tags`), you get a proposal to fold the plugin's skill into yours. One proposal waits per skill of yours: a later run updates it. The plugin's skill stays until you decide.
- **Move knowledge between places.** Skills of different projects are never merged, and a project's skill is never merged with a global one: a merge happens inside one project's folder, or inside the global folder, whose skills are all for every project already.

#### Names never shadow another skill

When two skills share a name, Claude Code runs one and hides the other: managed over personal (`~/.claude/skills`), personal over project. A project's merged `gitlab-mr` next to a personal `gitlab-mr` would never run in that project, and its knowledge would be lost there. So a name the plugin gives (to a merged skill, a new skill, a renamed one, or one moved to all projects) must differ from every skill name at every level: managed, personal, every project the plugin knows, and the bare names of plugin skills (`mermaid:render` counts as `render`). When it is taken:

- A project skill gets the project's name in front: `clinic-gitlab-mr`.
- A global skill gets a number: `atlassian-2`. So does a project skill whose prefixed name is taken too.
- Global merges are named first. When the global folder and a project both have GitLab twins, the global skill is `gitlab-mr` and the project one `clinic-gitlab-mr`.
- A rename to a taken name does not happen; the skill keeps its name.

`tidy --dry-run` shows the final names and says when the tool's name was taken.

A failed model run is tried again a day later, not a week. `tidy --dry-run` in `/self-learn:manage` shows what would be merged without changing anything; `tidy` runs it now.

### Broken twice: a check instead of more text

A saved habit or a skill step can be clear and still be ignored: "run the tests before every commit" is saved, and Claude commits without tests again. Rewriting the text does not help then. So Haiku also reports when Claude broke a saved habit or skipped what a skill says, and the task went wrong because of it. Each break is counted once per session (in `habits.json` for a habit, in `.learned` for a skill). At the second session with a break, the text is left alone and an **automatic check** is offered instead: Haiku's idea for a hook, test or script that would catch it, such as a `PreToolUse` hook that blocks `git commit` until the tests ran. The offer waits in `/self-learn:manage`; it is offered once. The plugin never adds a hook by itself: Claude shows you the exact hook and adds it only after you say yes. These offers are not announced when a session starts.

### Where things live

![Three hooks start the work. The plugin keeps its bookkeeping in its own data folder and saves what it learned into files that Claude Code loads by itself.](docs/parts.svg)

The plugin keeps two kinds of files apart:

- **Its own bookkeeping**, in the plugin's data folder: how far each session was read, every habit still being counted, the items waiting for your answer, a log of the model runs with their cost, and the tidy-up's state (`tidy.json`) and log of merges (`tidy-log.jsonl`). Claude never loads these files, so they cost no context.
- **What it learned**, in places Claude Code already loads by itself: project memory, `~/.claude/rules/`, and the skills folders. This is why the plugin needs no hook to load what it learned: Claude Code does it.

Two reviews can run at once (two sessions closing together), so every change to a bookkeeping file holds a short lock.

**Code map**

- `scripts/hook.js`: the entry point. Hook modes (`end`, `start`, `skill-used`), the background runs (`review`, `catch-up`), and the commands `/self-learn:manage` calls (`list`, `show`, `approve`, `reject`, `remove`, `global`, `runs`, `tidy`, `undo-merge`), and `learn` and `history` for `/self-learn:learn`
- `scripts/lib/review.js`: one review: reads the new lines, asks the models, saves what they found
- `scripts/lib/model.js`: the `claude -p` runs: Haiku finds and groups, Opus writes, checks, merges and shortens skills
- `scripts/lib/authoring.js`: finds the skill-authoring plugin, reads its guide and runs its check
- `scripts/lib/reach.js`: every skill a session can load (user, project, managed, plugins), marked ours or not
- `scripts/lib/tidy.js`: the weekly tidy-up: group, merge, shorten, report, undo
- `scripts/lib/pending.js`: the items that wait for your answer
- `scripts/lib/habits.js`: counts habits and saves the ones seen often enough
- `scripts/lib/skills.js`: writes, moves, archives and marks skills
- `scripts/lib/store.js`: the bookkeeping files, with the lock, and the log of model runs
- `scripts/lib/places.js`: where a project's memory and skills folders are
- `scripts/lib/transcript.js`: reads the session's saved conversation
- `evals/`: prompt tests (see below)

**Prompt tests.** `evals/cases/*.yaml` hold cases for the prompts: a one-time request does not become a habit, an error followed by a working way gives a skill, a repeat updates the known skill, the same tool with a new error updates that tool's skill, a twin of a hand-made or plugin skill is not written (a proposal instead), a broken rule gets a check offered, a skipped or contradicting step gets the skill simplified, the tidy-up groups twins by tool, and it groups a skill the plugin did not write only when that skill does the same job. `node evals/run.js --check` checks that the cases are well formed and costs nothing; the plugin tests run it. `node evals/run.js` runs every case through `claude -p` with your login and prints what each run cost (about $0.06 for all 13 at list prices); `node evals/run.js <case-name>` runs one.

## Commands

| Command | What it does |
|---|---|
| `/self-learn:learn` | Saves how a task was done in this session as a skill, now. Claude writes it with the whole session in view, checks the existing skills first so that one kind of task keeps one skill, shows you the result and asks what is wrong. Say what to save after the command, or just "save this as a skill" |
| `/self-learn:manage` | Lists the habits (saved ones and those still being counted), the skills written by the plugin, and the last tidy-up. Runs the tidy-up on request (`tidy --dry-run` first) and undoes a merge. It also shows, read-only, what else Claude's memory holds for the project: the notes Claude saved by itself and lines you added by hand. On request it removes one, makes one apply to every project, or approves and drops the items that wait for an answer. After a skill is removed, Claude reads the skills that are left and points out lines that still rely on it |

Nothing is announced when the background review learns something. `/self-learn:manage` is how you look.

**When to use `/self-learn:learn`.** The background review writes a skill only when it notices a working way found after a failure, and only after the session closes. Use the command when you already know that something is worth keeping, with or without a failure, and want it available at once. A skill saved this way is stored like every other learned skill: marked as the plugin's own, counted when used, archived when unused. The review of that same session leaves it alone, because it would rewrite it from a cut copy of the conversation that Claude saw whole. The command is for procedures only: a preference such as "always do X" belongs in Claude's memory.

**Learning from an earlier session.** Say which one: "/self-learn:learn from yesterday's deploy session", or the start of its id. Claude lists this project's sessions (id, date, name, first request), reads the one you mean, and saves a skill from it the usual way. Reading changes nothing in the old session. It runs once, when you ask.

## Settings

Claude Code asks for these when you install the plugin. To change them later, type `/plugin`, pick `self-learn`, and open its settings.

| Setting | Name | Default | What it changes |
|---|---|---|---|
| Learn habits | `learn_habits` | on | Off: no habit is counted or saved |
| Write skills | `learn_skills` | on | Off: no skill is written, and no Opus run happens |
| Shortest session to review | `min_requests` | 3 | A session with fewer new requests gets no model run, unless the next setting says otherwise |
| Tool calls that make a short session worth a review | `min_tool_calls` | 20 | A session with few requests is reviewed anyway when Claude called tools at least this many times |
| Archive unused skills after this many days | `archive_days` | 30 | How long an unused skill stays in Claude's sight |
| Model that writes skills | `skill_model` | `opus` | For example `sonnet` for cheaper skills |

## Good to know

- **What it costs is recorded.** Every model run is noted with its model, its time and the cost Claude Code reports for it. Ask Claude "what did self-learn cost this week", or see `runs` under `/self-learn:manage`. The cost is at list prices; with a subscription it is usage, not a bill.
- **The review sends conversation text to Claude**, the same way your session does: it runs `claude -p` with your login. Nothing else leaves your machine.
- **Learned text is plain text on your machine**, and you can edit all of it: the project's `MEMORY.md` and the `habit-*.md` notes next to it, `~/.claude/rules/habits.md`, and each `SKILL.md`.
- **A skill is written by a model from a conversation.** It can be wrong. The writer is told to keep only what the conversation shows worked and to replace passwords and keys with placeholders, but read a skill before you rely on it for something risky.
- **Skill descriptions share a small space.** Claude Code gives the descriptions of all skills 1% of its context and drops the descriptions of the least used skills first when they do not fit. This is why there is one skill per tool, twins are merged, and unused skills are archived.
- **A session that never closes** is reviewed once it was quiet for an hour and another session starts in the same project.
- **Memory turned off.** If Claude Code's memory is off for a project, a habit of that project is still counted but not saved there. It is saved for all projects once a second project shows it.
- **A broken review never blocks your work.** Every hook exits quietly on its own errors. A failed model run is tried again at the next session start, three times at most.
- The plugin reads the session's saved conversation file and writes into Claude Code's memory folder. Claude Code does not document the first format and does not promise the second for programs; if either changes, the plugin has to be updated.

## Requirements

- Node.js 18 or newer
- Claude Code with hooks, skills and memory

## Claude Code and Codex together

Both tools learn into one store: a habit or skill learned in one is there in the other. At each start, and after each review, the plugin also links skills between the tools, so each sees what the other has:

| Skills in | get a link in |
|---|---|
| `~/.claude/skills` | `~/.agents/skills` (Codex) |
| `~/.agents/skills`, `~/.codex/skills` | `~/.claude/skills` |
| `.claude/skills` and `.agents/skills` of a project | each other; the links are kept out of git through `.git/info/exclude` |

A name that exists on both sides is left alone, and no skill is copied or changed. A new link is seen from the next session on. Nothing is linked on a machine without `~/.codex`. Turn it off with `share_skills`. A skill that Claude Code starts on command only (`disable-model-invocation`) can start by itself in Codex, unless it has an `agents/openai.yaml`.

In Codex the plugin also shows the habits and the project's `MEMORY.md` at the start, because Codex does not load them itself. A Codex session is reviewed through Codex with your model there; `skill_model` is used only when it is not a Claude model. Settings go to `~/.config/malanka-marketplace/self-learn.json`, see [Codex](../../README.md#codex).
