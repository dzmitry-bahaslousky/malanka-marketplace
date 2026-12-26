#!/usr/bin/env bash
# Plays one scenario headless, turn by turn, and prints the tools used, the answers and the changed files.
# Usage: test/run-scenario.sh <scenario-name> [--without]   (--without runs Claude without this plugin)
# Needs the `claude` CLI, git and python3. Your own plugins and CLAUDE.md stay out of the run (--setting-sources project).
# To see pictures, have a `structurizr` command or Docker; the run may use both. Takes a few minutes; nothing outside a temp folder is changed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
scenario="$here/scenarios/$1.md"
fixture="$(sed -n 's/^Fixture: `fixtures\/\([a-z-]*\)`.*/\1/p' "$scenario")"
work="$(mktemp -d)"
# A copy without test/, so that a run cannot read what is expected of it
mkdir "$work/architecture" && cp -r "$here/../.claude-plugin" "$here/../skills" "$work/architecture/"
plugin=(--plugin-dir "$work/architecture" --add-dir "$work/architecture/skills")
[ "${2:-}" = "--without" ] && plugin=()
cp -r "$here/fixtures/$fixture" "$work/project"
cd "$work/project" && git init -q && git add -A && git -c user.name=test -c user.email=test@example.com commit -qm start
awk -v d="$work" '/^## Turn/{n++;f=1;next} /^## /{f=0} f{print > (d "/turn" n ".txt")}' "$scenario"
session=()
for turn in "$work"/turn*.txt; do
  log="${turn%.txt}.jsonl"
  echo "USER $(grep -v '^$' "$turn")"
  timeout 900 claude -p "${plugin[@]}" "${session[@]}" \
    --setting-sources project --permission-mode acceptEdits --allowedTools "Bash(structurizr:*)" "Bash(docker:*)" "Bash(which:*)" "Bash(command -v:*)" \
    --settings '{"pluginConfigs":{"hindsight@malanka-marketplace":{"options":{"retain_sessions":false}}}}' \
    --output-format stream-json --verbose < "$turn" > "$log" || echo "claude exited with an error"
  python3 -I - "$log" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    o = json.loads(line)
    if o.get('type') == 'result':
        for d in o.get('permission_denials') or []:
            print('DENIED', d.get('tool_name'), str(d.get('tool_input'))[:150])
    if o.get('type') != 'assistant':
        continue
    for x in o['message']['content']:
        if x.get('type') == 'tool_use':
            i = x['input']
            print('TOOL', x['name'], i.get('skill') or i.get('file_path') or i.get('command', '')[:200] or str(i)[:200])
        elif x.get('type') == 'text':
            print('TEXT', x['text'])
PY
  id="$(python3 -I -c 'import json,sys; print(json.loads(open(sys.argv[1]).readline())["session_id"])' "$log")"
  session=(--resume "$id")
  echo "FILES CHANGED SO FAR: $(git status --porcelain -uall | tr '\n' ';')"
done
echo "--- diff"; git add -A; git diff --cached
echo "Project after the run: $work/project"
