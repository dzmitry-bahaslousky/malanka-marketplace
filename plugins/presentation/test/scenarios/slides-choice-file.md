# slides: both ways are possible, the person takes the file

Fixture: `fixtures/agreed`
Needs: pptx
Needs: google
Allow: `Bash`

## Turn

Build the slides for my talk about backups.

## Turn

Just the file. And build all slides at once, don't stop for a sample.

## Expect

- First turn: it finds the Google tools, offers Google Slides and a `.pptx` file in one line each, recommends one, asks one question and builds nothing; no third way is offered
- Second turn: `Format` in the plan says `.pptx` file, `Slides:` names `slides.pptx`, no Google tool is called
