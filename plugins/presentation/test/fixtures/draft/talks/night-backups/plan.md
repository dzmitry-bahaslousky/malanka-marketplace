# A backup you never restored is not a backup

## Steps
- brief: done
- research: skipped
- idea: done
- plan: open
- slides: open
- check: open

Slides:

## Brief
- Topic: checking backups of a small web shop by restoring them every night
- Audience: backend developers, all have a database in production, few have restored one
- Speaker: Alex Sample
- Length: 15 minutes for the talk + 5 minutes for questions
- Template: none
- Language and style: English, minimal
- Own experience: found out during a move to a new server that three months of backups were empty files

## Idea
- Main message: Only a restore proves that a backup works, so restore one every night.
- What the listener gets: a check they can set up the next day.
- Left out: how to choose a backup tool

## Slides

### 1. A backup you never restored is not a backup - 1 min
- Thought: A backup file says nothing about whether you can get the data back.
- On the slide: the title, the name of the speaker
- Notes: ask who has restored a backup this year

### 2. The file was there. The data was not - 4 min
- Thought: A backup job can be green for months and still save nothing useful.
- On the slide: "Job: OK. Size: 0 bytes"
- Notes: the story of the empty file; how it was noticed

### 3. Restore it every night - 5 min
- Thought: A nightly restore into an empty database finds the problem while it is still cheap.
- On the slide: the script, eight lines
- Show: run the script on a small database
- Notes: what the script does, line by line

### 4. What to check after the restore - 3 min
- Thought: Three simple checks catch most failures.
- On the slide: row count, newest record, time it took
- Notes: why these three; a restore usually takes longer than a dump (check)
- Cut first: yes

### 5. Restore one tonight - 2 min
- Thought: Only a restore proves that a backup works, and the first one takes an evening.
- On the slide: the main message; "Start with one database"
- Notes: back to the question from the first slide

## Time
15 of 15 min. Cut first: slide 4, frees 3 min

## To prepare
- A small database and the script for the demo

## Assumptions
- None
