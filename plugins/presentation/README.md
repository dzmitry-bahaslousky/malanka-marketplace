# presentation

Leads a talk from the first idea to the day you give it, in six steps. You decide, study and try things out; Claude searches, proposes, builds the slides and points at weak spots.

```bash
/plugin install presentation@malanka-marketplace
```

Then say "help me prepare a talk about ..." in any language, or type `/presentation:brief`.

## The six steps

| Step | What Claude does | What you decide | Result |
|---|---|---|---|
| 1. `brief` | Asks for the topic, audience, length and template in one message | The conditions | The brief in `plan.md` |
| 2. `research` | Reads current sources, offers 5-8 topics with links and something to try | What to take, what to try out | `research.md` |
| 3. `idea` | Offers two or three different angles, recommends one | What the talk is about | One main message |
| 4. `plan` | Writes the talk slide by slide as text: a thought, the words, the minutes | What stays, what goes | An agreed plan |
| 5. `slides` | Looks at what is possible here, builds the slides in your template or in a minimal style, looks at every one | Google Slides or a `.pptx` file, how it looks | A presentation you can edit |
| 6. `check` | Checks time, readability, demo, facts and the ending | Whether it is ready | A list of fixes, and `check.md` for the day |

Each step has a command (`/presentation:plan` and so on), and Claude also starts the right one by itself.

**Example.** "Help me prepare a talk about feature flags." → who listens and for how long? → "backend developers, 20 minutes" → topics with sources, you take two → three angles, you choose "Every flag needs a date of death" → eight slides as text, you drop one and say "yes" → three sample slides, then the rest → a link → "Slide 5 cannot be read from the back row, and the demo needs a recording in case the network fails."

## What is fixed and what is not

- **Fixed:** what each step ends with, and the points where Claude waits for you: the topics, the angle, the plan, the look of the slides, the fixes.
- **Free:** the content, the order, the style. The default style is minimal; your template or your wishes win.
- **Any step can be skipped.** With your own outline you start at the plan. If you know what to say, research and idea are left out.
- **You can stop and come back.** The state is in `talks/<name>/plan.md`; ask to continue the talk.

## Google Slides or a file

| | Google Slides | `.pptx` file |
|---|---|---|
| Where it is | In your Google Drive | On your machine, nothing is uploaded |
| Needs | The `pptx` skill and the Google Drive connector; the Google Slides connector to check the result | The `pptx` skill |

If both are possible, Claude asks once and keeps your choice in the plan (`Format`). It does not ask if you have already said what you want ("make it in Google Slides"), or if only the file is possible. You can turn the file into Google Slides later; after that only the presentation is kept up to date.

## What you can rely on

- No slides before your "yes" to the plan.
- Claude does not make up your experience, numbers or stories. It leaves a marked place.
- Statements without a source are marked *(check)* and listed at the end.
- Nothing is uploaded unless you want Google Slides. Then only the finished slides are, never your template. Access to the presentation is never changed.
- Once the slides are built they are yours: later changes are made inside them, your manual edits stay.

## Requirements

| For | Needed | Without it |
|---|---|---|
| `slides` | The `pptx` skill: `/plugin marketplace add anthropics/skills`, then `/plugin install document-skills@anthropic-agent-skills`. It uses Node.js, Python and LibreOffice | Claude says so and stops |
| Google Slides | The Google Drive and Google Slides connectors of claude.ai, or similar tools | You get the `.pptx` file and can drag it into Drive yourself |
| `research` | Web access | Claude works with the material you give it |

## Good to know

- A template that exists only in Google Slides has to be downloaded as `.pptx` first (File > Download).
- After the upload a new picture can only be inserted from a public address, so give your pictures before the slides are built, or put them in by hand.
- The time in `check` is a calculation. Saying the talk aloud once is still the only real test.

## Testing the skills

`test/scenarios/` holds short conversations on invented topics, each with what Claude should do. Run one with `test/run-scenario.sh <name>`; add `--without` to compare with Claude without the plugin. Some need the `pptx` skill, whose plugin folder is given in `PPTX_PLUGIN`. The runs never reach Google: some use `test/fake-google.py`, which only pretends that the connectors are there and refuses every upload. A real upload has to be checked by hand.
