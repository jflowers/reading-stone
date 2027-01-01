---
tag: ci-cd
author: jay-flowers
category: gotcha
created_at: 2027-01-01T22:35:23Z
identity: ci-cd-20270101T223523-jay-flowers
tier: draft
as_of: "reading-stone@0c6699ddd4718b767dd1122e9e74719f8a6d2554"
---

Verifying a pinned reusable-workflow SHA against its release tag from the reviewer's seat: the in-workspace sibling clone (.uf/sibling-clones/gaze) is fetched tags-out — its packed-refs holds only refs/remotes/origin/main — so the tag→SHA mapping cannot be read locally. Corroborate with execution evidence instead: a `uses:` call at a nonexistent SHA fails job resolution, so green gaze-gate/gaze-report runs on the PR head prove the pinned commit exists and carries both workflows, and a green `go install .../cmd/gaze@vX.Y.Z` in the report job proves the tag is published on the module proxy. Exact tag↔SHA equality remains unproven locally and rests on the source repo's release gates (a release tag bakes its own workflow defaults) and pin-comment discipline.
