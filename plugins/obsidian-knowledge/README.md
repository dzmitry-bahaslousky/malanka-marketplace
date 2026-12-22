# obsidian-knowledge

Teaches Claude to use your Obsidian vault as long-term knowledge.

## Why

The official [Obsidian skills](https://github.com/obsidianmd/obsidian-skills) teach Claude note syntax and the command line. They don't say when to look in a vault or what is worth saving, so notes stay unread unless you ask for them by name. This plugin fills that gap and works well next to them.

## Skill

### `obsidian-knowledge`

- **Find:** when a task depends on people, processes, terms or past decisions, Claude searches the vault before answering and names the note it used.
- **Keep:** when you explain or decide something lasting, Claude proposes the text and the note, and saves it after your yes.
- **Don't keep:** secrets, current status, copies of other sources, guesses.

It holds no folder names or rules of a particular vault. Put those in a `CLAUDE.md` in the vault's root; Claude reads it first and it wins over the skill.

## Setup

Tell Claude where the vault is and when to use it, in `~/.claude/CLAUDE.md`. Without these lines the skill loads for direct questions at best, and rarely when the need is hidden inside another task:

```markdown
My Obsidian vault is at `<path>`. It is my long-term knowledge.
Load the skill `obsidian-knowledge:obsidian-knowledge` before you answer when the task involves
other people or a process, and when I state a new rule or decision, even in passing.
Skip it for purely technical work.
```

## Install

```
/plugin install obsidian-knowledge@malanka-marketplace
```
