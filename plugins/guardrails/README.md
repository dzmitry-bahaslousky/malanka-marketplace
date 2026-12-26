# guardrails

Checks that run before Claude acts and can say no.

A rule written in Claude's instructions is a request: Claude may forget it or decide this case is an exception. This plugin puts four checks, and any rules of your own, into hooks, small programs that Claude Code runs by itself before each tool call. A hook can refuse the call, and Claude reads the reason and tries another way.

The plugin names no programming language and no language's tools, so it works the same in any project. What is specific to your project goes into one file, `.claude/guardrails.json`.

## How it works

![Every Bash, Edit and Write call passes the guardrails hook before it runs. A deny sends the reason back to Claude. A small record per session remembers searches, checked files and questioned commands.](docs/checks.svg)

1. **Claude asks for a tool call**, for example "edit `price.txt`" or "run `git reset --hard`". Before the tool runs, Claude Code starts the plugin's hook and hands it the request as JSON.
2. **The hook runs the checks for that tool.** A terminal command meets the git bypass check, then your own rules, then the destructive command check. A file edit meets the protected files check, then your own rules, then look before you edit. When a rule and look before you edit both have questions, they come together in one stop.
3. **A "no" carries a reason.** Claude Code does not run the tool and shows Claude the reason. The reason always says what to do instead, because Claude acts on it: a bare "blocked" only makes it look for another way around.
4. **A small record per session remembers what happened.** Every hook run is a new program that remembers nothing, so the record is a file in the plugin's data folder. Two more hooks keep it current: after a search, `post` saves the words searched for; when you send a message or the conversation is compacted, `reset` forgets them, because they describe code that may have changed since.
5. **At the end the watched files are compared** with what they were when you sent your message. This step runs only in a project with rules or protected files.

**When the hook itself fails.** A request it cannot read whole (larger than 1 MB, or broken) is refused: a check that cannot see a request cannot know it is safe. Any other error of its own lets the call run, with a warning: a broken guardrail must not freeze your work.

**Code map**

- `scripts/hook.js`: the entry point; one mode per hook (`pre`, `post`, `reset`, `finish`)
- `scripts/lib/rules.js`: reads your rules and finds the ones that match
- `scripts/lib/snapshot.js`: remembers and compares the watched files
- `scripts/preview.js`: shows what your rules cover
- `scripts/lib/git-bypass.js`, `scripts/lib/dangerous.js`: the two checks on terminal commands
- `scripts/lib/files.js`: the two checks on file edits, and which searches count
- `scripts/lib/shell.js`: splits a command the way a shell does, through quotes, `sudo`, `sh -c` and `eval`
- `scripts/lib/state.js`: the session record and the snapshot
- `scripts/lib/config.js`, `scripts/lib/glob.js`: reads `.claude/guardrails.json` and matches its `.gitignore`-style patterns

## The four checks

| Check | What it stops | How often |
|---|---|---|
| Git check bypass | `git commit --no-verify`, and pointing git at another hooks folder (`core.hooksPath`) | Every time |
| Protected files | Editing an existing file that your project lists as protected, such as the settings of a code checker | Every time |
| Destructive commands | `rm -r`, `git reset --hard`, `git clean -f`, a forced `git push`, `git branch -D`, `DROP TABLE`, `TRUNCATE TABLE`, `DELETE FROM`, plus your own patterns | Once per command |
| Look before you edit | The first edit of each file in a session | Once per file |

### Destructive commands

The command is stopped once. Claude must list what it changes or deletes, write the one-line command that undoes it, and quote your instruction. The same command sent again then passes. The question "how do I undo this?" often shows that nothing can, which is the point.

### Look before you edit

Example: Claude wants to edit `price.txt`.

1. If Claude searched the project for the word `price` since your last message, the edit passes. It has already looked.
2. If not, the edit is stopped with three tasks: list every file that refers to this file, say what those files rely on that the change alters, and quote your instruction.
3. Claude searches, answers, and sends the edit again. It passes, and so do later edits of that file.

The full order of questions the check asks:

![The look-before-edit check asks its questions from top to bottom. A yes to most of them lets the edit pass. A sensitive file skips every shortcut. The last step stops the edit once and marks the file checked, so the same edit sent again passes.](docs/look.svg)

Details:

- A search counts when it looks across files (the Grep tool, or `rg`, `grep`, `git grep`, `ag`, `ack` in the terminal) and contains the file's name without its extension as a whole word. A search for `payments` gives no credit for `payment.py`.
- Reading the file does not count. Claude Code requires that before every edit, so it shows nothing about the files around it.
- Names shared by too many files, such as `index`, `main`, `utils` or `config`, never give credit.
- Your next message clears the credit, and so does compaction (when Claude Code replaces older conversation with a summary). An old search may describe code that has changed.
- Edits made by a subagent (a helper session that Claude starts) pass. The main session is the one that is checked.
- **Sensitive files get no shortcuts.** Their first edit always gets the full questions: `.env` files, `*.pem`, `*.key`, SSH keys, `credentials*`, `secrets.*`, anything in a folder named `auth`, `security`, `secrets`, `payment(s)`, `billing` or `migrations`, `.github/workflows`, and `.claude/guardrails.json` itself.

## Your own rules

A rule says what is touched, how strict to be (`explain` unless you say otherwise), and what Claude should read at that moment. Protecting tests is one such rule:

```json
{
  "rules": [
    {
      "name": "tests",
      "when": { "files": ["test"], "change": "existing" },
      "say": "Fix the code, not the test. A test changes only when the requirement changed."
    }
  ]
}
```

Example: a test expects a 10% discount and the code gives 5%. Claude goes to change the test. The edit is stopped, and Claude has to name the words of your request that call for it. If there are none, it fixes the code or asks you. If you did ask for a new discount, it says so, sends the edit again, and the edit passes.

| `do` | What happens |
|---|---|
| `block` | Refused every time |
| `explain`, the default | Refused once per file, or per command, for each of your messages. Claude gives the reason, and the retry passes |
| `report` | Not stopped, only named at the end |

| `when` | Meaning |
|---|---|
| `files` | Patterns, as in the lists below |
| `except` | Patterns the rule leaves out |
| `change` | `existing`: changing or deleting a file that was there before this request. `new`: adding one. `any`: both, the default |
| `commands` | Regular expressions. Each command of a line is compared on its own, so `^terraform destroy` also finds `cd infra && terraform destroy` |

- **The strictest rule wins** when several match.
- **A rule with a mistake is left out,** and Claude is told about it once, so that you hear of it. The other rules keep working.
- **The end check.** When you send a message, the plugin remembers what the files watched by rules look like. When Claude is about to finish, it compares. This also finds what a terminal command changed. If Claude's answer does not name every such file, Claude is sent back to check them and name each with its reason. Files in `protectedFiles` and `.claude/guardrails.json` itself are compared too, once the project has a rule for files or protected files.
- **See what a rule covers** before you rely on it: `node scripts/preview.js <project-folder>` in the plugin's folder, or ask Claude to "check my guardrails rules". It changes nothing.

`/guardrails:setup` offers ready rules for tests, migrations, API contracts, libraries and releases, with your project's own folders.

## Configure a project

Ask Claude to "set up guardrails", or run `/guardrails:setup`. Claude looks at the project, proposes the lists and writes the file after you confirm. Or write it by hand:

```json
{
  "protectedFiles": ["checkstyle.xml", ".editorconfig"],
  "sensitive": ["deploy"],
  "exempt": ["**/build/**"],
  "dangerousCommands": ["terraform\\s+destroy"],
  "maxDenials": 20
}
```

| Key | What it does |
|---|---|
| `rules` | Your own rules, see above |
| `protectedFiles` | Claude cannot edit an existing file that matches. Creating a new one is allowed |
| `sensitive` | Added to the built-in sensitive list |
| `exempt` | Matching files skip the look-before-edit check. Sensitive files are never exempt |
| `dangerousCommands` | Extra regular expressions for destructive commands |
| `maxDenials` | A budget per request: after this many stopped first edits since your last message, other files pass. Your next message starts a new count. Sensitive files are always checked |

Patterns work like `.gitignore`. A name with no slash matches at any depth, and a folder name covers everything inside it. A pattern with a slash is matched from the project root. `**` crosses folders. Upper and lower case are ignored.

Without this file, protected files and rules do nothing and the other three checks use their defaults.

## Turn a check off

Each check has its own switch in the plugin's settings: `git_bypass`, `protected_files`, `dangerous_commands`, `look_before_edit`. `rules` switches your own rules and the check at the end. All are on by default.

## Limits

- **The answers are not checked.** After a stop, the retry passes whatever Claude wrote. The checks work because Claude, given a concrete question, usually does run the search. They are a strong nudge, not a proof.
- **These are pattern checks, not a sandbox.** The hooks read the text of a command. They see through quotes, `sudo`, `sh -c "..."` and `eval`, but not through a command built while it runs, such as one stored in a variable or fed to a shell from a here-document. For real isolation use Claude Code's permission settings or a sandbox.
- **Files are guarded in the edit tools only.** A terminal command that rewrites a protected file is not stopped; the check at the end names it afterwards.
- **Rules do not read intentions.** An honest change of a test is stopped once like any other, and code bent to fit one example of a test is not noticed. That still needs a review.
- **The end check has blind spots:** files that git ignores, more than 5,000 watched files, and changes you made yourself while Claude worked, which it cannot tell from Claude's. In files over 1 MB it compares size and time, not content.
- **Several calls in one message.** When Claude sends a search and an edit together, or two edits of the same file together, the order the checks run in is not defined, so the second one may pass.
- **They cost time.** Each first edit of a file costs one extra step. For a change across many files, use `exempt` or `maxDenials`.
- A request larger than 1 MB is refused, because a check that cannot read all of a request cannot know it is safe.

## Requirements

Node.js 18 or newer on your `PATH`. Without it the hooks do not run and nothing is checked.

## Install

```
/plugin install guardrails@malanka-marketplace
```

## Credits

The ideas come from the guardrail hooks in [ECC](https://github.com/affaan-m/ecc) (MIT): GateGuard, config protection and the `--no-verify` blocker. This plugin is a smaller, language-neutral rewrite and shares no code with it.

## In Codex

Works in Codex with the same `.claude/guardrails.json`. A patch is checked file by file and answered once; one protected file stops the whole patch. Allow the hooks once with `/hooks`: until then nothing is checked. Settings go to `~/.config/malanka-marketplace/guardrails.json`, see [Codex](../../README.md#codex).
