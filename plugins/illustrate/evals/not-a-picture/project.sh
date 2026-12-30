#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs
cat > docs/login.md <<'EOF'
# Login

The browser sends the name and the password to the API. The API asks the user service
whether they are right. The user service answers. The API sets a session cookie.
EOF
