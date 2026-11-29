---
name: scheduled-jobs
description: Create, list, change, remove, or debug scheduled jobs on this Linux machine — user and system crontabs, /etc/cron.d, and systemd timers. Use when the user wants a script or command to run on a schedule on their machine or server ("run this every night", "add a cron job", "why didn't my cron job run", "convert this cron to a systemd timer", "добавь в крон"). Not for Claude Code's own scheduled cloud agents or in-session reminders.
---

# Scheduled jobs on Linux

Cron syntax is easy. What breaks jobs is how they run: no terminal, a near-empty environment, nobody watching the output. Most failures are silent, so every job you set up must be checked, not just written.

## 1. Look before you change

Run these first and read the results:

```bash
crontab -l 2>/dev/null          # this user's jobs
sudo -n true 2>/dev/null && sudo crontab -l 2>/dev/null   # root's jobs, only if sudo needs no password
ls /etc/cron.d/ 2>/dev/null
systemctl list-timers --all --no-pager 2>/dev/null
```

Then check that a scheduler is actually running:

```bash
systemctl is-active cron crond 2>/dev/null || pgrep -a 'cron|crond'
```

- **On WSL** (`grep -qi microsoft /proc/version`): cron is often not running, and systemd may be off. If `ps -p 1 -o comm=` is not `systemd`, systemd timers will not work either. Tell the user, and offer either `sudo service cron start` (lasts until WSL restarts) or enabling systemd with `[boot] systemd=true` in `/etc/wsl.conf` followed by `wsl --shutdown` from Windows. Do not edit `/etc/wsl.conf` without asking.
- **No scheduler at all**: say so before writing any job. A job with no scheduler never runs and gives no error.

## 2. Choose cron or a systemd timer

- **Cron** — simple, one line, available almost everywhere. Default for user-level jobs.
- **systemd timer** — pick it when the job must **catch up after the machine was off** (`Persistent=true`), needs **logs in `journalctl`**, needs **resource limits** or **dependencies** (for example, run only after the network is up), or the user already uses timers.

If the user names one, use it. If the machine is a laptop or a WSL instance that is often off, recommend a timer for anything daily or less frequent, because cron silently skips runs that fall while the machine is off.

## 3. Rules every cron job follows

Each rule below exists because breaking it makes the job fail with no visible error.

1. **Full paths, or set `PATH`.** Cron's `PATH` is only `/usr/bin:/bin`, and it reads no `~/.bashrc` or `~/.profile`. So `node`, `python` from a virtualenv, `nvm`, `pyenv`, `docker` from `/usr/local/bin` are all "command not found". Use `command -v <tool>` to get the full path, or put a `PATH=...` line at the top of the crontab.
2. **Escape `%`.** In a crontab command, `%` means "new line, and the rest goes to stdin". Write `date +\%F`, not `date +%F`. Better: move anything non-trivial into a script file, where `%` is normal.
3. **Send output to a log.** Without mail set up, output and errors vanish. Append `>> "$HOME/.local/state/cron/<job>.log" 2>&1` (create the folder first). For root jobs use `/var/log/<job>.log`.
4. **`cd` explicitly.** Jobs start in the user's home folder. Use `cd /path/to/project && ./run.sh` or absolute paths inside the script.
5. **Prevent overlap** for anything that could run longer than its interval: `flock -n /tmp/<job>.lock <command>` skips a run while the previous one is still going.
6. **Day-of-month and day-of-week are OR'ed.** When both fields are restricted, the job runs when *either* matches. `0 9 13 * 5` runs on every 13th *and* every Friday. For "Friday the 13th", restrict one field and test the other in the command: `0 9 13 * * [ "$(date +\%u)" = 5 ] && ...`.
7. **Time zone is the machine's.** Check with `timedatectl` or `date`. Write the schedule in machine time, and tell the user the conversion if they spoke in another zone. `CRON_TZ=` works in cronie but not in Debian/Ubuntu cron, so don't rely on it there.
8. **Shell is `/bin/sh`**, not bash. Bash-only syntax (`[[ ]]`, `source`, arrays) fails. Put `SHELL=/bin/bash` at the top of the crontab, or use a script with a `#!/bin/bash` line.
9. **System crontabs have a user field.** `/etc/crontab` and files in `/etc/cron.d/` take `min hour dom mon dow USER command`. User crontabs (`crontab -e`) have no user field. Files in `/etc/cron.d/` must not contain a dot in the name, or cron ignores them on Debian/Ubuntu.
10. **End the crontab with a newline.** Some cron versions ignore a last line with no newline.

## 4. Edit crontabs safely

`crontab -r` deletes every job with no confirmation, and `crontab <file>` replaces the whole crontab. So never edit by rewriting from memory.

1. Back up: `crontab -l > "$HOME/.crontab.bak.$(date +%Y%m%d%H%M%S)" 2>/dev/null`
2. Add a line: `( crontab -l 2>/dev/null; echo '<line>' ) | crontab -`
3. Remove or change a line: `crontab -l | grep -vF '<unique part of line>' | crontab -` — first show the user the exact line that will go, and check the `grep` matches only that line.
4. Mark each job you add with a trailing comment, for example `# claude: nightly-backup`, so it can be found and removed later.
5. Show `crontab -l` afterwards.

Never run `crontab -r`. Ask before touching root's crontab or `/etc/cron.d/`.

## 5. Write a systemd timer

User-level timer (no root needed). Two files in `~/.config/systemd/user/`:

```ini
# backup.service
[Unit]
Description=Nightly backup

[Service]
Type=oneshot
WorkingDirectory=%h/projects/app
ExecStart=%h/projects/app/backup.sh
```

```ini
# backup.timer
[Unit]
Description=Run backup nightly

[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true
RandomizedDelaySec=5min

[Install]
WantedBy=timers.target
```

Then:

```bash
systemctl --user daemon-reload
systemctl --user enable --now backup.timer
systemctl --user list-timers backup.timer
```

- Check a schedule before using it: `systemd-analyze calendar '*-*-* 03:00:00'` shows the next run.
- `ExecStart` needs an absolute path. `%h` means the user's home folder.
- User timers stop when the user logs out, unless lingering is on: `loginctl enable-linger "$USER"`. Mention this on servers.
- System-wide timers go in `/etc/systemd/system/` and use `sudo systemctl` without `--user`. Ask before creating them.
- Logs: `journalctl --user -u backup.service -n 50`.

## 6. Prove it works

A job is not done until it has run once in its real environment.

- **Cron:** run the command under cron's environment first:
  `env -i HOME="$HOME" PATH=/usr/bin:/bin SHELL=/bin/sh sh -c '<command>'`
  If that fails, the job will fail. Optionally add a temporary `* * * * *` copy, wait a minute, read the log, then remove it.
- **Timer:** `systemctl --user start backup.service`, then read `journalctl --user -u backup.service -n 20`.

Tell the user where the log is, when the next run is, and how to remove the job.

## 7. Debug "my job didn't run"

Check in this order and stop at the first failure:

1. Is the scheduler running? (section 1)
2. Is the job installed where you think? `crontab -l` for the right user, or `systemctl list-timers`.
3. Did cron start it? `journalctl -u cron -u crond --since today` or `grep CRON /var/log/syslog`. A line with `CMD (...)` means it started; the failure is in the command.
4. Does it run in cron's environment? (`env -i` test in section 6). Most failures are here: `PATH`, missing env vars, relative paths.
5. Is the schedule what the user meant? Recheck the fields, the time zone, and the day-of-month/day-of-week OR rule.
6. Was the machine off or asleep at that time? Cron skips; suggest a timer with `Persistent=true`.
7. Permissions: is the script executable (`chmod +x`)? Is the user allowed to use cron (`/etc/cron.allow`, `/etc/cron.deny`)?

## Schedule reference

```
┌ minute (0-59)
│ ┌ hour (0-23)
│ │ ┌ day of month (1-31)
│ │ │ ┌ month (1-12)
│ │ │ │ ┌ day of week (0-7, 0 and 7 = Sunday)
* * * * *  command
```

- `*/15 * * * *` — every 15 minutes
- `0 3 * * *` — every day at 03:00
- `30 8 * * 1-5` — weekdays at 08:30
- `0 0 1 * *` — first day of every month at midnight
- `@reboot` — once at boot (cron's environment is even thinner then; add `sleep 30` if the job needs the network)

systemd equivalents for `OnCalendar=`: `*:0/15`, `*-*-* 03:00:00`, `Mon..Fri 08:30`, `*-*-01 00:00:00`, `daily`, `weekly`.
