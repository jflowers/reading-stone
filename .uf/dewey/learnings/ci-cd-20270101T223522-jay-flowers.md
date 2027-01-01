---
tag: ci-cd
author: jay-flowers
category: pattern
created_at: 2027-01-01T22:35:22Z
identity: ci-cd-20270101T223522-jay-flowers
tier: draft
as_of: "reading-stone@0c6699ddd4718b767dd1122e9e74719f8a6d2554"
---

reading-stone's .github/workflows/ci.yml carries exactly six Gaze-version references that form one version unit and must move in lockstep on a bump: the two reusable-workflow `uses:` SHA pins (reusable_gaze_gate.yml, reusable_gaze_ai_report.yml) with their `# vX.Y.Z` comments, the two `gaze-version:` inputs, the gaze report job's `GAZE_VERSION:` env, and the Go-requirement comment ("gaze vX.Y.Z needs Go 1.27.5"). The in-file discipline comments above each reusable call ("Bump the SHA, its comment and gaze-version with GAZE_VERSION above/below") name all references except the Go-requirement comment; grep the version literal repo-wide to verify a bump is complete — it matches exactly six lines, all in ci.yml, and no other tracked file names a Gaze release version.
