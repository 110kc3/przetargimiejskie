# Repository instructions

Read [TODO.md](TODO.md) and the relevant project documentation before editing.

## Sources and invariants

- `AGENTS.md` is canonical; `CLAUDE.md` must contain exactly the same bytes. Edit the
  source, reconcile any independent mirror edits, then synchronize in the same change.
- In-flight execution tasks belong to the active section of `TODO.md`.

## Workflow Rules

- **Git generated-file conflicts:** take both sources and rebuild. Stage only the conflicted sources and the rebuilt generated files, then commit and push. Do not use `git add -A`.

## Code style

- Do not add comments to code. Make code self-explanatory through descriptive
  names, small focused functions and clear control flow. Put rationale and usage
  explanations in Markdown documentation.
