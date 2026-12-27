---
tag: release-pipeline
author: jay-flowers
category: gotcha
created_at: 2026-12-27T21:57:32Z
identity: release-pipeline-20261227T215732-jay-flowers
tier: draft
as_of: "reading-stone@cc709a7a1a869cfeb38267ff54f8f03f45dc6e8c"
---

When a CI gate becomes required through an aggregate check (reading-stone's CI OK composes scope + test + gaze gate), consumers that verify enumerated check names cannot see the aggregate's composition: jflowers/ship's release preflight checks only the names in release.yml's ci_checks input, so a red gate under a green aggregate lets a tag be cut and a release shipped from a HEAD the required gate would reject. Whenever a job becomes required — directly or through an aggregate — update every enumerated check-name list (release preflight ci_checks, branch protection required checks) in the same change; the aggregate does not propagate.
