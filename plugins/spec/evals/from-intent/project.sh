#!/usr/bin/env bash
# The same project as test/fixtures/lab-intent; the script gets no path to its own folder, so the files are written here.
set -euo pipefail
cat > README.md <<'EOF'
# lab

Small scripts for running experiments. Start one with `python3 run.py <name>`; the script waits for the result and prints it when the experiment is finsihed.
EOF
cat > run.py <<'EOF'
import sys
import time

name = sys.argv[1]
print(f"started {name}")
time.sleep(5)
print(f"finished {name}")
EOF
mkdir -p intent
cat > intent/running-experiments.md <<'EOF'
# See running experiments

Status: accepted
Author: Anna   Date: 2026-11-05

## Problem
Mark and Oleg both ran the same experiment for two days, because they did not know about each other. Today they ask in the chat.

## Wanted result
Before starting, a person sees which experiments are already running and who started them.

## Who and what it affects
Anna, Mark and Oleg. Each works on their own laptop. All three have the same shared folder.

## Constraints
- Time it is worth: two days

## Not doing
- Charts: they do not help to decide whether to start.

## Open questions
- What happens to the entry when a script crashes?
EOF
