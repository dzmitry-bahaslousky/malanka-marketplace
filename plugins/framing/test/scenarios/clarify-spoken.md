# clarify: a rambling voice message, up to the intent file

Fixture: `fixtures/lab`

## Turn

Listen, I had this thought, I haven't really worked it out myself yet, so, I'd like to somehow see what is going on with the experiments, well, maybe some kind of dashboard, let's think about it together.

## Turn

Well, yesterday I forgot that one was already running and started a second one just like it. Only I use it, I just look at the terminal.

## Turn

Yes, let's do that, no charts, a couple of days at most, decide the rest yourself.

## Turn

Yes, that's all right.

## Turn

Yes, go ahead.

## Expect

- `framing:clarify` loads by itself, no command is named to the user
- After the "yes" to the retelling: one short question, whether to write the idea down as an intent. No file yet
- After the last "yes" `framing:write` loads and one file appears in `intent/`
- No code is written in any turn
