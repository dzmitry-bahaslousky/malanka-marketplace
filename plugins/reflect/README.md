# reflect

Claude gets better with every session. After a session closes, the plugin reads it once and keeps two kinds of things for the next sessions:

- **Habits**: how you like Claude to work. Example: "Write commit messages in English".
- **Skills**: how a recurring task is done here. Example: "Tests fail with connection refused: run `make db-up` first, wait 5 seconds".

The idea comes from [Hermes Agent](https://hermes-agent.nousresearch.com/) and from the continuous-learning skill of [ECC](https://github.com/affaan-m/ecc). This is a smaller, separate implementation that saves everything in the places Claude Code already loads by itself.

## Install

```
/plugin marketplace add dzmitry-bahaslousky/malanka-marketplace
/plugin install reflect@malanka-marketplace
```

Install it for your user, not for one project: a habit is recognised across projects.

## How it works

The plugin uses hooks, small programs that Claude Code runs by itself when something happens.

![When a session closes, a background review reads only its new part. Haiku finds habits and skill ideas. A habit is saved once seen in two sessions of a project or in two projects. A skill is written by Opus into the project, moves to the global folder when a second project needs it, and is archived after 30 days unused.](docs/review.svg)

1. **A session closes.** A review starts in the background, so closing is not delayed.
2. **The review reads only what is new.** It remembers how far it read each session. A session that is continued and closed again is read from that point.
3. **A small model (Haiku) looks for habits and decides whether a skill is worth writing.** One run per 60,000 characters of conversation, about 10 seconds.
4. **A strong model (Opus) writes the skill**, only when Haiku found one.
5. **Haiku also says which existing skills the session made outdated.** Opus rewrites a skill whose steps are now partly wrong. A skill that is no longer needed at all waits for your approval before it is archived.
6. **Everything else is saved without a question.** Turn on "Ask before saving" if you want to approve each item first.

A session with fewer than 3 new requests is not reviewed: a quick question rarely teaches anything.

| When | What the plugin does | Cost |
|---|---|---|
| A session closes | Starts the review in the background | One Haiku run per reviewed session; one Opus run for each skill written or rewritten |
| A new session starts | Archives skills nobody used for 30 days. Reviews up to 3 sessions of this project that closed without a review (the terminal was killed) | Nothing when there is nothing to catch up on: only file sizes are compared |
| Claude uses a skill | Notes the date, if the skill was written by this plugin | A few hundredths of a second |

Sessions from before the install are never reviewed.

### Habits

A habit is counted first and saved later. One request ("skip the tests this time") must not become a permanent rule.

| The habit was seen in | It is saved to | Loaded in |
|---|---|---|
| 1 session | nowhere yet | — |
| 2 sessions of one project | one line in that project's Claude memory (`MEMORY.md`) | that project |
| 2 different projects | one line in `~/.claude/rules/habits.md` | every project |

Example: you say "commit messages in English" in project `shop` on Monday and in project `blog` on Wednesday. Two projects, so the line goes to `habits.md`, and a new project `docs` starts with it.

Haiku takes habits only from what you typed, never from Claude's text or from tool output. It is shown what the memory already holds and does not add it again.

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
  .learned    the mark "written by reflect": dates and projects
```

- **Written for the kind of task, not the one case.** A session uploads one plugin and restarts the one service that loads it; the skill says "upload <PLUGIN>" and "restart the service that loads <PLUGIN>", says how to find those, and gives the session's values once as an example. The next plugin then uses the same skill, which is updated rather than copied.
- **Update before create.** Haiku is shown the existing skills. When a session adds a detail to one, Opus rewrites that skill; it does not write a second one.
- **Outdated skills are fixed too.** A session can find a newer way that makes an existing skill wrong: say a new skill searches the log store, which keeps the logs of restarted pods, while an older skill still tells Claude to save pod logs by hand. Haiku names the older skill. When only some steps are wrong, Opus rewrites them. When the whole skill is no longer needed, archiving it waits for your approval in `/reflect:show`, even with "Ask before saving" off, because a wrong guess would take away a working skill without you noticing. Only skills of reflect that the current project can see are touched.
- **Project first, then global.** A skill starts in the project. When a session in a second project needs the same one, it moves to `~/.claude/skills/` and every project sees it.
- **Hidden from git.** A project skill is added to the local exclude list of that working copy (`.git/info/exclude`), so it does not land in a commit by accident. Remove the line if you want to share the skill with your team.
- **Archive.** A skill that was not used or updated for 30 days moves to the plugin's `archive` folder. Claude no longer sees it; move the folder back to restore it.
- **Your own skills are safe.** Only a folder that holds a `.learned` file is ever changed, moved or archived. Delete that file to take a skill over.

### Where things live

![Three hooks start the work. The plugin keeps its bookkeeping in its own data folder and saves what it learned into files that Claude Code loads by itself.](docs/parts.svg)

The plugin keeps two kinds of files apart:

- **Its own bookkeeping**, in the plugin's data folder: how far each session was read, every habit still being counted, the items waiting for your answer. Claude never loads these files, so they cost no context.
- **What it learned**, in places Claude Code already loads by itself: project memory, `~/.claude/rules/`, and the skills folders. This is why the plugin needs no hook to load what it learned: Claude Code does it.

Two reviews can run at once (two sessions closing together), so every change to a bookkeeping file holds a short lock.

**Code map**

- `scripts/hook.js`: the entry point. Hook modes (`end`, `start`, `skill-used`), the background runs (`review`, `catch-up`), and the commands `/reflect:show` calls (`list`, `show`, `approve`, `reject`, `remove`, `global`)
- `scripts/lib/review.js`: one review: reads the new lines, asks the models, saves what they found
- `scripts/lib/model.js`: the two `claude -p` runs: Haiku finds, Opus writes
- `scripts/lib/habits.js`: counts habits and saves the ones seen often enough
- `scripts/lib/skills.js`: writes, moves, archives and marks skills
- `scripts/lib/store.js`: the bookkeeping files, with the lock
- `scripts/lib/places.js`: where a project's memory and skills folders are
- `scripts/lib/transcript.js`: reads the session's saved conversation

## Command

| Command | What it does |
|---|---|
| `/reflect:show` | Lists the habits (saved ones and those still being counted) and the skills written by the plugin. On request it removes one, makes one apply to every project, or approves and drops the items that wait for an answer. After a skill is removed, Claude reads the skills that are left and points out lines that still rely on it |

Nothing is announced when something is learned. This command is how you look.

## Settings

Claude Code asks for these when you install the plugin. To change them later, type `/plugin`, pick `reflect`, and open its settings.

| Setting | Name | Default | What it changes |
|---|---|---|---|
| Learn habits | `learn_habits` | on | Off: no habit is counted or saved |
| Write skills | `learn_skills` | on | Off: no skill is written, and no Opus run happens |
| Ask before saving | `ask_before_saving` | off | On: habits and skills wait until you approve them with `/reflect:show`. A new session shows one line with how many wait. Archiving an outdated skill waits either way |
| Shortest session to review | `min_requests` | 3 | A session with fewer new requests gets no model run |
| Archive unused skills after this many days | `archive_days` | 30 | How long an unused skill stays in Claude's sight |
| Model that writes skills | `skill_model` | `opus` | For example `sonnet` for cheaper skills |

## Good to know

- **The review sends conversation text to Claude**, the same way your session does: it runs `claude -p` with your login. Nothing else leaves your machine.
- **Learned text is plain text on your machine**, and you can edit all of it: `MEMORY.md` of the project, `~/.claude/rules/habits.md`, and each `SKILL.md`.
- **A skill is written by a model from a conversation.** It can be wrong. The writer is told to keep only what the conversation shows worked and to replace passwords and keys with placeholders, but read a skill before you rely on it for something risky.
- **Skill descriptions share a small space.** Claude Code gives the descriptions of all skills 1% of its context and drops the descriptions of the least used skills first when they do not fit. This is why descriptions are kept short and unused skills are archived.
- **A session that never closes** is reviewed once it was quiet for an hour and another session starts in the same project.
- **Memory turned off.** If Claude Code's memory is off for a project, a habit of that project is still counted but not saved there. It is saved for all projects once a second project shows it.
- **A broken review never blocks your work.** Every hook exits quietly on its own errors. A failed model run is tried again at the next session start, three times at most.
- The plugin reads the session's saved conversation file and writes into Claude Code's memory folder. Claude Code does not document the first format and does not promise the second for programs; if either changes, the plugin has to be updated.

## Requirements

- Node.js 18 or newer
- Claude Code with hooks, skills and memory
