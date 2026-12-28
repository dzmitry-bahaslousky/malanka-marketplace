---
description: "A new skill is asked for with all facts given: short, specific, with test tasks"
max_turns: 60
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

Make a skill for our release notes. Input is a list of merged changes, output is a file like notes/release-1.8.md: one part for shoppers, one for shop staff, plain words, no ticket numbers, and a last line that says how many internal changes were left out. Never mention security fixes in detail: write "Security improvements". You have everything you need, don't ask me anything, and don't run paid tests: just prepare them.
