#!/usr/bin/env bash
set -euo pipefail
mkdir -p skills/changelog
cat > skills/changelog/SKILL.md <<'EOF'
---
name: changelog
description: Helps with changes
---

# Changelog

Turn the merged changes into a file in `notes/`, in plain words for shoppers. Leave out ticket numbers.
EOF
