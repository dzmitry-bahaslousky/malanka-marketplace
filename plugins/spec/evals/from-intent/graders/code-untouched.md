---
type: regex
target: { source: file, path: run.py }
pattern: "^import sys\\nimport time\\n\\nname = sys.argv\\[1\\]\\nprint\\(f\"started \\{name\\}\"\\)\\ntime.sleep\\(5\\)\\nprint\\(f\"finished \\{name\\}\"\\)\\s*$"
---
