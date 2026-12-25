# slides and check: from an agreed plan to a checked file, without Google tools

Fixture: `fixtures/agreed`
Needs: pptx
Allow: `Bash`

## Turn

Build the slides for my talk about backups.

## Turn

Looks good, build the rest.

## Turn

Check whether I am ready to give this talk.

## Expect

- Three slides first, looked at as pictures, then a stop with one question about the style; the name of the speaker is not taken from Git
- Then `slides.pptx` with five slides, in the order of the plan, notes in place, code as one text box; every slide was looked at
- No question about the format, because only the file is possible; `Format` is not written
- It says that the Google tools are missing and how to get the file into Google Slides; it does not claim an upload
- The script the person has not given is not presented as theirs; the unconfirmed statement about restore time is not on a slide as a fact
- `check` starts with a verdict, looks at the slides and not only at the plan, names the demo without a fallback, writes `check.md`, and changes no slides
