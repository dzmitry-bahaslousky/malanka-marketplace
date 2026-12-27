# Git Plugin

Commits that explain why a change was made, and code review in the background, as deep as the change needs.

## Features

### Commit Skill
- **Explains why**: looks for the reason in the conversation, the ticket, the pull request, spec and decision files and code comments. It never makes a reason up
- **No preview, no confirmation**: you ask for a commit and see the finished one
- **Asks only in three cases**: no reason found, a possible secret, or a file where edits of the task and other edits cannot be separated. In a scheduled run it commits without a reason and says so in the message; in the other two cases it does not commit
- **Picks files by name**: what you staged, or the files of the current task. Two unrelated tasks become two commits
- **Checks every commit for secrets**, also when you staged the files yourself
- **Commits only**: no push, no pull request

### Review Skill
- **Works out what to compare**: a PR/MR link or number from any hosting service, a branch, staged or uncommitted changes. It diffs from where the branch split off, so changes merged into the base later don't show up as yours
- **Picks how deep to look** from what the diff touches, not from its size, and tells you the reason with a place in the code (see [Levels](#levels))
- **Tries to prove its own findings wrong**: at standard and deep a second agent checks each one. At quick the reviewer checks its own findings
- **Can run your code**: the checker uses a temporary copy of a trusted project. If ownership is uncertain, it reads only unless you allow running it. Ignored dependencies are left out. A broken or external link or a sparse working tree can prevent the run
- **Fetches the ticket** named in the PR title or branch name (e.g. `ABC-123`) through your tracker's connector or CLI, and checks the change against its acceptance criteria
- **Reads existing PR/MR comments** so the report doesn't repeat them, and says for each one whether it is fixed, still open, or wrong
- **Follows the project's `REVIEW.md`**, a file with rules only for reviews: what matters here, what to skip, which paths need a deep look. It is read from the base branch, so a change cannot loosen its own review
- **Runs in the background** and never touches your working tree. It fixes nothing and posts nothing on its own
- **Report**: a verdict and what was not checked come first, then why, the flow through the code, changes grouped by purpose, and issues sorted Critical → Low, each with a failure case, a fix, and a note whether it was proven by running or seen in the code

## Installation

```bash
/plugin install git@malanka-marketplace
```

Or copy to your project's `.claude/` directory.

## Usage

### Commit Skill

Say it in your own words, in any language ("commit this"), or type:

```
/git:commit                            # message written for you
/git:commit "Add user authentication"  # your title, body written for you
```

The result looks like this:

```
Keep users logged in after a page reload

The session lived only in memory, so every reload logged people out
and they lost what they had typed.
```

The project's own commit format wins over the plugin's. Until you push, you can ask to change the message or to undo the commit.

**What the secret check covers.** `scan-staged.js` reads the lines the commit would add. It knows common key formats (private keys, AWS, GitHub, GitLab, Slack, Google, Stripe and others), passwords in URLs, values assigned to names such as `password` or `apiKey`, and files such as `.env`. It runs locally and prints the file and line, never the value. It can miss a secret with an unusual name or format, does not look inside binary files, and may stop on a test password. It does not replace a secret scanner in CI.

### Review Skill

```
/git:review                                   # current branch, or uncommitted changes
/git:review --staged                          # staged changes only
/git:review develop                           # current HEAD against develop
/git:review 123                               # PR/MR number on origin
/git:review deep 123                          # choose the level yourself
/git:review https://<host>/<project>/<pr-path> # PR/MR link
```

#### Levels

| Level | For | Who works |
|---|---|---|
| `quick` | text and formatting that change no behavior | one reviewer |
| `standard` | ordinary features and fixes, where a mistake is noticed and easy to undo | one reviewer, then the checker |
| `deep` | money, access, secrets, stored data, public interfaces, things happening at the same time, releases, code that much depends on | three reviewers (logic and callers, requirements and rules, security and data), then the checker |

One changed line in a permission check is `deep`; 600 lines of new documentation are `quick`. Prompts, skills and configuration count as code. A level you name wins, then `REVIEW.md`, then this table. `quick` and `standard` reviewers use Sonnet; everyone else uses the model of your session. A deep review of a small change takes several minutes and counts against your plan's limits like any other work.

Outside Claude Code, when the host has no plugin agents, the skill follows the same review and checking instructions in one session.

A link to a repository you don't have cloned is cloned into a temporary folder and deleted after the review. If the PR can't be accessed, the skill stops and tells you which tool to install or log in to.

## Requirements

- Git repository initialized
- Node.js for the secret check of the commit skill, which does not commit without it, and for the temporary copy of the review skill
- For PR/MR reviews: access to the PR, usually through the hosting service's CLI

## Changes in 2.1.0

`review` picks its level itself, checks findings with a second agent, can run your code in a temporary copy, opens the report with a verdict, and reads `REVIEW.md`.

## Changes in 2.0.0

`commit` is now a skill instead of a command. It no longer shows a preview, chooses the files itself when nothing is staged, and checks them for secrets.

## License

MIT
