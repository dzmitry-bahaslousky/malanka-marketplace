#!/usr/bin/env bash
set -euo pipefail
cat > interest.md <<'EOF'
# Backdated deposits

A savings account pays 0.02% interest a day, posted every evening. It holds 5,000 from 1 June,
so every day brings 1.00.

On 8 June a deposit of 5,000 is entered with the value date 5 June. For interest, the money
counts from 5 June, although the bank only learns about it on 8 June. The evening posting of
8 June therefore holds two things: the interest of 8 June on 10,000, and the missing interest
for 5, 6 and 7 June.
EOF
