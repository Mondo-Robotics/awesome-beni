# Contribution Guidelines

One repository, one line. Keep it short.

## What belongs here

- A Beni-related open-source project with a public repository and a real license.
- Nothing that is only a landing page, a closed beta, or a duplicate of an existing entry.

## Inclusion and removal

- Entries link to the project's own page; nothing is hosted, mirrored or redistributed here.
- Descriptions are written by us in one line. Images, model files and long excerpts from the source are not copied.
- An author who would rather not be listed, or who wants the wording changed, can open an issue and the entry will be updated or removed.

## Inclusion criteria

Every candidate is checked against the gates and five scores in
[docs/inclusion-criteria.md](docs/inclusion-criteria.md), and the scores are
rendered as a radar chart with `python tools/radar.py scores.json`.

## Format

```markdown
- [Repository](https://github.com/owner/repo) - One sentence on what it does.
```

- Capital first letter, period at the end, one line.
- Link the repository itself, without a trailing slash.
- Put the entry in the projects list, in the order that reads best.
- Only link documentation inside a repository if the repository itself does not already cover it.

## Respect existing entries

- Do not rewrite a description that someone else contributed. If it needs a
  change, say so in the pull request or open an issue and let the author decide.
- The exceptions are factual errors, broken links, or wording that breaks the
  format rules above. When you fix one, mention it in the pull request.
- Moving an entry between sections is fine; carrying its description over
  unchanged is not optional.

## Before you open a pull request

1. Check that the link resolves and the project still works.
2. Search the readme for the name and the URL to avoid duplicates.
3. Run `npx awesome-lint`. CI runs the same check.

By participating you agree to follow the [code of conduct](code-of-conduct.md). All contributions are released under [CC0 1.0](license).
