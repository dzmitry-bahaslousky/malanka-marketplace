#!/usr/bin/env bash
# Runs one scenario headless with this plugin and java-core, then prints the skills loaded,
# the files read and written, and the final answer. Usage: test/run-scenario.sh <scenario-name>
# Needs the `claude` CLI and python3. Takes a few minutes; nothing outside a temp folder is changed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
plugins="$(cd "$here/../.." && pwd)"
scenario="$here/scenarios/$1.md"
fixture="$(sed -n 's/^Fixture: `fixtures\/\([a-z-]*\)`.*/\1/p' "$scenario")"
work="$(mktemp -d)"
cp -r "$here/fixtures/$fixture" "$work/project"
cd "$work/project" && git init -q
awk '/^## Prompt/{f=1;next} /^## /{f=0} f' "$scenario" > "$work/prompt.txt"
timeout 900 claude -p \
  --plugin-dir "$plugins/java-spring" --plugin-dir "$plugins/java-core" \
  --permission-mode acceptEdits \
  --settings '{"pluginConfigs":{"hindsight@malanka-marketplace":{"options":{"retain_sessions":false}}}}' \
  --output-format stream-json --verbose < "$work/prompt.txt" > "$work/run.jsonl" || true
python3 -I - "$work/run.jsonl" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    o = json.loads(line)
    if o.get('type') != 'assistant':
        continue
    for x in o['message']['content']:
        if x.get('type') == 'tool_use' and x['name'] in ('Skill', 'Read', 'Write', 'Edit'):
            arg = x['input'].get('skill') or x['input'].get('file_path')
            print('TOOL', x['name'], arg)
        elif x.get('type') == 'text':
            print('TEXT', x['text'][:1500])
PY
echo "Project after the run: $work/project"
