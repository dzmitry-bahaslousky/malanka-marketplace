#!/usr/bin/env bash
set -euo pipefail
mkdir -p assets site
cat > README.md <<'EOF'
# otterly

Retries that don't bite. A tiny, cheerful HTTP retry helper named after otters, who hold
hands so that nobody drifts away.

## Install

    npm install otterly

## Why jitter?

Your server trips. A thousand clients notice. All of them wait exactly one second and knock
again, at the same moment, and the poor thing falls over again just as it was getting up.
otterly gives every client a slightly different wait, so they come back one by one and the
server stays on its feet.
EOF
cat > site/brand.css <<'EOF'
:root {
  --river: #0f6e84;
  --foam: #eaf7f6;
  --otter: #8a5a3c;
  --sunrise: #ffb14e;
  --ink: #17323a;
  font-family: "Nunito", system-ui, sans-serif;
}
EOF
