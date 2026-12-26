# Ready rules

Take only what fits the project, and put in the folders and commands it really has. The patterns below are examples.

`explain` is the default level, so rules at that level have no `do`. Choose `block` or `report` only for a reason you can name to the user.

| Set | Offer it when | Level |
|---|---|---|
| Tests | the project has tests | `explain` |
| Expected results | there are snapshot or golden files that tests compare with | `explain` |
| Applied migrations | there is a folder of numbered or dated database migrations | `block` for existing files, new ones stay free |
| API contract | other people or programs use a contract file | `explain` |
| Libraries | the project lists its dependencies in a file | `report` |
| Release and deployment | the project has a deploy or publish command | `explain`, or `block` when only people may do it |

```json
{
  "rules": [
    {
      "name": "tests",
      "when": { "files": ["test", "*.test.*"], "change": "existing" },
      "say": "Fix the code, not the test. A test changes only when the requirement changed."
    },
    {
      "name": "applied migrations",
      "when": { "files": ["db/migrations"], "change": "existing" },
      "do": "block",
      "say": "This migration may already have run somewhere. Add a new one instead."
    },
    {
      "name": "API contract",
      "when": { "files": ["openapi.yaml"], "change": "existing" },
      "say": "Other programs rely on this contract. Say which existing calls would stop working."
    },
    {
      "name": "libraries",
      "when": { "files": ["package.json"] },
      "do": "report"
    },
    {
      "name": "release",
      "when": { "commands": ["^npm publish"] },
      "say": "A published version cannot be taken back."
    }
  ]
}
```

- Match the tests' real places. When expected results live elsewhere, add them to the same rule.
- `say` is read by Claude at the moment it is stopped. Write what to do instead, in one or two sentences.
- Prefer few rules. Every `explain` costs one extra step per file, so it belongs on files that change rarely or matter much.
