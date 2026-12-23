#!/usr/bin/env bash
# Runs one scenario headless and prints the skills loaded, the files read and written, and the answer.
# Usage: test/run-scenario.sh <scenario-name> [--without]   (--without runs Claude without this plugin)
# Needs the `claude` CLI and python3. Takes a few minutes; nothing outside a temp folder is changed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
scenario="$here/scenarios/$1.md"
fixture="$(sed -n 's/^Fixture: `fixtures\/\([a-z-]*\)`.*/\1/p' "$scenario")"
# --add-dir: a headless run may not read files outside its project, so the skill's references would stay closed
plugin=(--plugin-dir "$here/.." --add-dir "$here/../skills")
[ "${2:-}" = "--without" ] && plugin=()
work="$(mktemp -d)"
cp -r "$here/fixtures/$fixture" "$work/project"
cd "$work/project" && git init -q
awk '/^## Prompt/{f=1;next} /^## /{f=0} f' "$scenario" > "$work/prompt.txt"
timeout 900 claude -p "${plugin[@]}" \
  --permission-mode acceptEdits \
  --settings '{"pluginConfigs":{"hindsight@malanka-marketplace":{"options":{"retain_sessions":false}}}}' \
  --output-format stream-json --verbose < "$work/prompt.txt" > "$work/run.jsonl" || echo "claude exited with an error"
python3 -I - "$work/run.jsonl" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    o = json.loads(line)
    if o.get('type') == 'result':
        for d in o.get('permission_denials') or []:
            print('DENIED', d.get('tool_name'), str(d.get('tool_input'))[:150])
    if o.get('type') != 'assistant':
        continue
    for x in o['message']['content']:
        if x.get('type') == 'tool_use' and x['name'] in ('Skill', 'Read', 'Write', 'Edit', 'Bash'):
            arg = x['input'].get('skill') or x['input'].get('file_path') or x['input'].get('command', '')[:200]
            print('TOOL', x['name'], arg)
        elif x.get('type') == 'text':
            print('TEXT', x['text'])
PY
echo "Project after the run: $work/project"
