---
tag: ci-cd
author: jay-flowers
category: pattern
created_at: 2026-12-17T16:57:44Z
identity: ci-cd-20261217T165744-jay-flowers
tier: draft
as_of: "reading-stone@e81969579feba73343297ddc2002b15bcc2e81fc"
---

For GitHub Actions guard/signal workflows whose failing verdict is itself the artifact, use a concurrency group with `cancel-in-progress: false` (e.g. `${{ github.workflow }}-${{ github.ref }}`): GitHub reports a cancelled in-progress run as cancelled/neutral, which erases a failing verdict before anyone sees it. This is a deliberate, documented deviation from the CI-012 SHOULD that recommends cancel-in-progress for non-default branches, and the deviation carries an inline rationale in the workflow file. Org precedent for the failure mode: unbound-force/gaze#372 — cancel-in-progress concurrency left cancelled runs counting oddly and blocking a merge train; unbound-force/gaze#428 — `CI OK` switched to `always()` so cancelled runs read red rather than skipped. Applied in zero-dot-force/reading-stone PR #71 (.github/workflows/name-guard.yml:21-23).
