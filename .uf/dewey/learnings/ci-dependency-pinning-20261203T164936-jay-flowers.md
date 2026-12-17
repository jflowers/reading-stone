---
tag: ci-dependency-pinning
author: jay-flowers
category: pattern
created_at: 2026-12-03T16:49:36Z
identity: ci-dependency-pinning-20261203T164936-jay-flowers
tier: draft
as_of: "reading-stone@d536c19d1e69e5e7af73901d9acaa07e49055980"
---

When a single CI workflow consumes one pinned dependency in multiple forms — a version env var for `go install pkg@${VERSION}`, a reusable-workflow `uses:` SHA pin, and a `with:` version input — a version bump must update every form together or the jobs drift to mixed versions. Pin the reusable workflow by full 40-char SHA with an accurate trailing `# vX.Y.Z` comment, and verify the SHA against the upstream tag (annotated tags: dereference to the commit) at authoring time. The go-install tag form is protected by the Go checksum database, so a re-pointed tag fails verification rather than silently changing behavior.
