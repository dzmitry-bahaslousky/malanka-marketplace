# linux

Linux system tools for Claude Code.

## Skills

### `scheduled-jobs`

Helps Claude create, list, change, remove and debug scheduled jobs on your machine: user and system crontabs, `/etc/cron.d`, and systemd timers.

Claude already knows cron syntax. This skill teaches it the traps that make jobs fail with no error:

- cron's near-empty environment (`PATH=/usr/bin:/bin`, no `~/.bashrc`)
- `%` in a crontab line, lost output, `/bin/sh` instead of bash
- day-of-month and day-of-week combined with OR
- runs skipped while the machine is off, overlapping runs
- `crontab -r` wiping everything, editing crontabs safely
- cron or systemd not running on WSL

It also makes Claude test every new job in cron's real environment and tell you where the log is and when it runs next.

Examples:

- "run `backup.sh` every night at 3"
- "why didn't my cron job run?"
- "turn this cron line into a systemd timer"

It does not cover Claude Code's own scheduled cloud agents (`/schedule`) or in-session reminders.

## Install

```
/plugin install linux@malanka-marketplace
```
