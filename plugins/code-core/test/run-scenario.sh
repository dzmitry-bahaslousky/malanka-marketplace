#!/usr/bin/env bash
# Runs one scenario headless and prints whether the conventions were loaded, the tools used, the answer and the diff.
# Usage: test/run-scenario.sh <scenario-name> [--without | --plugin <folder>]
#   --without            runs Claude without this plugin, to compare
#   --plugin <folder>    runs another plugin folder instead, for example an older version
# Needs the `claude` CLI, git and python3. Your own plugins and CLAUDE.md stay out of the run (--setting-sources project).
# Takes a few minutes; nothing outside a temp folder is changed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
scenario="$here/scenarios/$1.md"
source="$here/.."
[ "${2:-}" = "--plugin" ] && source="$(cd "$3" && pwd)"
fixture="$(sed -n 's/^Fixture: `\([^`]*\)`.*/\1/p' "$scenario")"
work="$(mktemp -d)"
# A copy without test/, so that a run cannot read what is expected of it
mkdir "$work/plugin" && cp -r "$source/.claude-plugin" "$source/skills" "$work/plugin/"
plugin=(--plugin-dir "$work/plugin")
[ "${2:-}" = "--without" ] && plugin=()

cp -r "$here/$fixture" "$work/project"
cd "$work/project" && git init -q && git add -A && git -c user.name=test -c user.email=test@example.com commit -qm start
awk '/^## Prompt/{f=1;next} /^## /{f=0} f' "$scenario" > "$work/prompt.txt"
PYTHONDONTWRITEBYTECODE=1 timeout 900 claude -p "${plugin[@]}" \
  --setting-sources project --permission-mode acceptEdits \
  --allowedTools "Bash(python3 *)" "Bash(node *)" "Bash(npm test *)" \
  --settings '{"pluginConfigs":{"hindsight@malanka-marketplace":{"options":{"retain_sessions":false}}}}' \
  --output-format stream-json --verbose < "$work/prompt.txt" > "$work/run.jsonl" || echo "claude exited with an error"
python3 -I - "$work/run.jsonl" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    o = json.loads(line)
    if o.get('type') == 'result':
        print('COST', o.get('total_cost_usd'), 'TURNS', o.get('num_turns'), 'ERROR', o.get('is_error'))
    if o.get('type') != 'assistant':
        continue
    for x in o['message']['content']:
        if x.get('type') == 'tool_use':
            i = x['input']
            print('TOOL', x['name'], i.get('skill') or i.get('file_path') or str(i.get('command', i))[:200])
        elif x.get('type') == 'text':
            print('TEXT', x['text'])
PY
git add -A -N . && git diff
echo "Project after the run: $work/project"
