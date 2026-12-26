#!/usr/bin/env bash
# The same project as test/fixtures/lab; the script gets no path to its own folder, so the files are written here.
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
