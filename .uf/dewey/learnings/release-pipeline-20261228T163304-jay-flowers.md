---
tag: release-pipeline
author: jay-flowers
category: gotcha
created_at: 2026-12-28T16:33:04Z
identity: release-pipeline-20261228T163304-jay-flowers
tier: draft
as_of: "reading-stone@caad57eb0163d7f99d89fae9f7f6c683ab50e72d"
---

Dependabot pin-bump PRs for jflowers/ship's reusable workflows quote the upstream commit subjects in the PR body. When a quoted subject names a tool blocked by this repo's Name guard pattern, the Name guard check fails on the pull request's body text while the diff itself stays clean — the guard greps tracked files, file paths, and the PR title and body, and fails closed on search errors. Remedy: a maintainer edits the PR body; the guard re-runs on the pull_request `edited` event and clears. `@dependabot rebase` or `recreate` regenerates the body from the same upstream commit subjects and re-trips the guard. Because the guard is a signal, not a required status check, and deps-automerge merges ship pin bumps once required checks pass, the body edit has to happen before the bump merges carrying the red signal.
