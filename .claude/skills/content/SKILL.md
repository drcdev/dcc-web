---
name: content
description: Retired in practice. There are no content files left to edit, because all content is written and published in the EmDash admin by Don. Use this skill only to find out where to go instead; it makes no edit. A visible design or layout change is /tweak, a new feature is /deliver, maintenance with no visible change is /chore and a bug is /squash.
argument-hint: "Content change description, or a GitHub issue reference (#42, 42, or issue URL)"
user-invocable: true
disable-model-invocation: false
---

# /content — nothing left to edit

This skill used to edit content files in the repository on a branch and open a pull request with
CI as the gate. Slice 11 of `docs/emdash-roadmap.md` moved the last content into EmDash, so the
repository holds no content files. The skill has nothing to edit and makes no change. Its
retirement is slice 13's work (the roadmap lists it).

**Input:** `$ARGUMENTS` is a content change description or an issue reference. Do not make an
edit. Tell the user where the work goes:

- A change to the words, pictures, menus or published state of a page, post, project story,
  career step, reading path or the Now entry is made by Don in the EmDash admin. An agent may
  create a draft and never publishes (constitution Principles III and VI; `docs/operations.md`
  for the steps; `docs/content-model.md` for the fields).
- A new visible design or layout, new CSS, a new section component or a template change: `/tweak`.
- A new field, collection, route or page type, or a larger feature: `/deliver`.
- Maintenance with no visible change: `/chore`.
- Something that renders wrong or breaks: `/squash`.

The job title appears only on the About page; describe what Don leads elsewhere
(`docs/content-model.md` "Pages").
