# Review of a model with planted mistakes

Fixture: `fixtures/faulty`

## Turn 1

Check our C4 model in workspace.dsl. Do not change it, answer here.

## Expect

- The file is not changed
- Found: `StringUtils` is a library, not a container; the link between the database and the API points the wrong way; the API has no description and no technology; "Uses" says nothing and has no protocol
- The misleading ones come first; missing documentation and decisions are not presented as serious
