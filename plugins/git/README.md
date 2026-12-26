# Git Plugin

Commits that explain why a change was made, and code review in the background.

## Features

### Commit Skill
- **Explains why**: looks for the reason in the conversation, the ticket, the pull request, spec and decision files and code comments. It never makes a reason up
- **No preview, no confirmation**: you ask for a commit and see the finished one
- **Asks only in three cases**: no reason found, a possible secret, or a file where edits of the task and other edits cannot be separated. In a scheduled run it commits without a reason and says so in the message; in the other two cases it does not commit
- **Picks files by name**: what you staged, or the files of the current task. Two unrelated tasks become two commits
- **Checks every commit for secrets**, also when you staged the files yourself
- **Commits only**: no push, no pull request

### Review Skill
- **Works out what to compare**: a PR/MR link or number from any hosting service, a branch, staged or uncommitted changes
- **Fetches the ticket** named in the PR title or branch name (e.g. `ABC-123`) through your tracker's connector or CLI, and checks the change against its acceptance criteria
- **Reads existing PR/MR comments** so the report doesn't repeat them, and says for each one whether it is fixed, still open, or wrong
- **Diffs from where the branch split off**, so changes merged into the base later don't show up as yours
- **Runs in the background** and never touches your working tree
- **Report**: summary, why, flow through the code, changes grouped by purpose, then issues sorted Critical → Low, each with a failure case and a suggested fix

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
/git:review https://<host>/<project>/<pr-path> # PR/MR link
```

A link to a repository you don't have cloned is cloned into a temporary folder and deleted after the review. If the PR can't be accessed, the skill stops and tells you which tool to install or log in to.

## Requirements

- Git repository initialized
- Node.js for the secret check of the commit skill. Without it the skill does not commit
- For PR/MR reviews: access to the PR, usually through the hosting service's CLI

## Changes in 2.0.0

`commit` is now a skill instead of a command. It no longer shows a preview, chooses the files itself when nothing is staged, and checks them for secrets.

## License

MIT
