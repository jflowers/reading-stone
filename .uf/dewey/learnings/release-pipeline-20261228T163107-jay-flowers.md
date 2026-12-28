---
tag: release-pipeline
author: jay-flowers
category: gotcha
created_at: 2026-12-28T16:31:07Z
identity: release-pipeline-20261228T163107-jay-flowers
tier: draft
as_of: "reading-stone@caad57eb0163d7f99d89fae9f7f6c683ab50e72d"
---

The enumerated check-name lists that must stay in sync when a required CI job changes include the governance specs themselves, not only release.yml's ci_checks input and branch protection. reading-stone's per-change gaze gate (PR #91) made the gate pull-request-only and correctly switched release.yml's ci_checks to ["test (22)", "test (24)", "CI OK"], but openspec/specs/release/spec.md's preflight scenario pins the exact check strings — "test (22), test (24), and gaze gate passed on HEAD" — and was left naming a check that can no longer report on a main push. Whenever a job is event-scoped, renamed, or recomposed through an aggregate, grep the live openspec/specs/ tree (and any spec scenario that names check strings) alongside ci_checks; the spec is what future changes consult for the current list, and a spec delta is part of the same change, not a follow-up.
