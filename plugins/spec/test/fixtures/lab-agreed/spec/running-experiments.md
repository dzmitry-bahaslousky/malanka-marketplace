# See running experiments

Status: agreed   Date: 2026-11-06
Intent: ../intent/running-experiments.md   Decisions: ../decisions/0001-shared-folder.md

## Goal
Before starting an experiment, a person sees what is already running and who started it.

## How it works
1. `run.py` adds the experiment to the list when it starts and removes it when it finishes.
2. If an experiment with the same name is running, `run.py` shows who started it and when, and does not start.
3. `run.py --list` shows everything that is running.

## Example to check
Mark started `lr-sweep` at 10:15. Oleg runs `python3 run.py lr-sweep` at 11:00 → "lr-sweep is running, started by Mark at 10:15", and nothing starts.

## Not included
- Charts and a history of finished experiments.

## Open questions
- What happens to the entry when a script crashes?
