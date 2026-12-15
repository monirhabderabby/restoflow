# Project skills

Put each custom skill in its own folder: `.claude/skills/<skill-name>/SKILL.md` (frontmatter `name`, `description` = when to use; body = instructions; optional helper files alongside).

Guidelines
- One skill = one repeatable workflow (e.g. "add an API module", "run acceptance check"). Don't duplicate content from `CLAUDE.md` or `projects-docs/` — link to it.
- Skills must obey `CLAUDE.md` (fixed root layout, docs in `projects-docs/`, one task at a time).
- No skills are defined yet; add them only when a workflow is repeated.

Hooks/settings: only add to `.claude/settings.json` when there is a concrete benefit (currently: deny reading `.env*`).
