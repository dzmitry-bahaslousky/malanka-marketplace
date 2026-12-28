#!/usr/bin/env bash
set -euo pipefail
mkdir -p skills notes
cat > CLAUDE.md <<'EOF'
# shop

A small online shop. Skills of this project live in `skills/`.
EOF
cat > notes/release-1.8.md <<'EOF'
# 1.8

**For shoppers**
- You can now pay with a saved card.

**For shop staff**
- Refunds appear in the daily report.

Not mentioned: 6 internal changes.
EOF
