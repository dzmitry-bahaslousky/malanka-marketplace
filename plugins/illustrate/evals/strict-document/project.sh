#!/usr/bin/env bash
set -euo pipefail
mkdir -p docs
cat > docs/returns-review.md <<'EOF'
# Review of the returns process

Prepared for the operations board. Version 2.1.

## 1. Scope

This review covers returned parcels at the northern depot between arrival and refund.

## 2. Findings

Every returned parcel is inspected twice: once for damage, once for completeness. Both
inspections are done by the same team at the same desk. After the first inspection the
parcel is put back at the end of the same queue. A parcel waits about 40 minutes in the
queue; each inspection takes about 5 minutes.

## 3. Recommendation

Carry out both inspections in one visit to the desk.
EOF
