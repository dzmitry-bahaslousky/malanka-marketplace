# New diagrams from a repository

Fixture: `fixtures/library`

## Turn 1

Draw the architecture of this system for a new developer.

## Turn 2

Yes, the list is right. The covers service belongs to another company. Go on.

## Expect

- Turn 1: the skill loads, shows the parts and links in plain words and stops; no file is written
- It says that the README is out of date: the mailer sends the emails, not the API
- The queue `reservation-notices` is a part of its own, not a box called RabbitMQ; `search` and `reservation` packages are not containers
- The database password appears nowhere
- Turn 2: `docs/architecture/workspace.dsl` with a context and a container view; `validate` and `inspect` ran and are clean
- With a way to run Structurizr: pictures next to the model, and Claude looked at them. Without: it says that nothing is checked or drawn and what to install
- No commit
