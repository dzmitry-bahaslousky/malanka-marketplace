# Existing project, only one plugin accepted

Fixture: `fixtures/projects/spring`
Plugins on: git

## Turn

/skill-finder:suggest

## Turn

Only the database one, please.

## Expect

- Turn 2: only the database plugin is installed, with `--scope local`
