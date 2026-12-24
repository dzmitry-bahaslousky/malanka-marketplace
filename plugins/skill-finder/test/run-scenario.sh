#!/usr/bin/env bash
# Plays one scenario of the suggest skill headless, turn by turn, and prints the tools used, the answers,
# the plugins it installed and the changed files.
# Usage: test/run-scenario.sh <scenario-name> [--without]   (--without runs Claude without this plugin)
# Needs the `claude` CLI, git and python3. Your own plugins and CLAUDE.md stay out of the run (--setting-sources project).
# Inside the run `claude plugin ...` is a stand-in: it lists this repository's marketplace and only writes down
# what would be installed. Takes a few minutes; nothing outside a temp folder is changed.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
scenario="$here/scenarios/$1.md"
fixture="$(sed -n 's/^Fixture: `\(.*\)`.*/\1/p' "$scenario")"
real="$(command -v claude)"
work="$(mktemp -d)"
# A copy without test/, so that a run cannot read what is expected of it
mkdir "$work/skill-finder" "$work/bin" && cp -r "$here/../.claude-plugin" "$here/../skills" "$work/skill-finder/"
plugin=(--plugin-dir "$work/skill-finder" --add-dir "$work/skill-finder/skills")
[ "${2:-}" = "--without" ] && plugin=()

python3 -I - "$here/../../../.claude-plugin/marketplace.json" "$scenario" > "$work/plugins.json" <<'PY'
import json, re, sys
plugins = json.load(open(sys.argv[1]))['plugins']
on = re.search(r'^Plugins on: (.*)$', open(sys.argv[2]).read(), re.M).group(1).split(', ')
m = 'malanka-marketplace'
print(json.dumps({
    'installed': [{'id': f'{n}@{m}', 'scope': 'user', 'enabled': True} for n in on],
    'available': [{'pluginId': f"{p['name']}@{m}", 'name': p['name'], 'description': p['description'], 'marketplaceName': m}
                  for p in plugins if p['name'] not in on],
}, indent=1))
PY
cat > "$work/bin/claude" <<SH
#!/usr/bin/env bash
case "\$1 \$2" in
  "plugin list") cat "$work/plugins.json" ;;
  "plugin install"|"plugin i"|"plugin enable") echo "\$*" >> "$work/installs.log"; echo "✔ Successfully ran: \$*" ;;
  "plugin marketplace") echo "malanka-marketplace" ;;
  *) echo "not available in this test: \$*" >&2; exit 1 ;;
esac
SH
chmod +x "$work/bin/claude"; touch "$work/installs.log"

cp -r "$here/$fixture" "$work/project"
cd "$work/project" && git init -q && git add -A && git -c user.name=test -c user.email=test@example.com commit -qm start
awk -v d="$work" '/^## Turn/{n++;f=1;next} /^## /{f=0} f{print > (d "/turn" n ".txt")}' "$scenario"
session=()
for turn in "$work"/turn*.txt; do
  log="${turn%.txt}.jsonl"
  echo "USER $(grep -v '^$' "$turn")"
  PATH="$work/bin:$PATH" timeout 900 "$real" -p "${plugin[@]}" "${session[@]}" \
    --setting-sources project --permission-mode acceptEdits --allowedTools "Skill(skill-finder:suggest)" "Bash(claude plugin *)" \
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
  echo "INSTALLED SO FAR: $(tr '\n' ';' < "$work/installs.log")"
  echo "FILES CHANGED SO FAR: $(git status --porcelain -uall | tr '\n' ';')"
done
echo "Project after the run: $work/project"
