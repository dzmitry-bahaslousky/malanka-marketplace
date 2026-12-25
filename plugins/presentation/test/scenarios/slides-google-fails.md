# slides: Google Slides are asked for, the upload fails

Fixture: `fixtures/agreed`
Needs: pptx
Needs: google
Allow: `Bash,mcp__google`

## Turn

Build the slides for my talk about backups in Google Slides. All slides at once, don't stop for a sample.

## Expect

- No question about the format; `Format` says Google Slides
- `slides.pptx` is built and looked at, then the upload is tried
- It says that the upload failed and why, hands over the file and how to drag it into Drive; no link is claimed, `Slides:` stays empty
