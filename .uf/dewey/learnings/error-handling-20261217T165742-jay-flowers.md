---
tag: error-handling
author: jay-flowers
category: gotcha
created_at: 2026-12-17T16:57:42Z
identity: error-handling-20261217T165742-jay-flowers
tier: draft
as_of: "reading-stone@e81969579feba73343297ddc2002b15bcc2e81fc"
---

Fail-closed shell checks must not trust a single pipeline status under `set -o pipefail`: in `producer | grep pattern || rc=$?`, pipefail returns the rightmost non-zero status, so grep's no-match exit 1 masks a failed producer (e.g. `git ls-files` exiting 128) and the check reads the error as clean. Capture the producer status separately — write producer output to a temp file or shell variable and run `check` on the producer status before grepping the captured output. `PIPESTATUS` read immediately after the pipeline also works, but the `|| rc=$?` guard (needed under GitHub's default `bash -e`) clobbers it. Observed in review of zero-dot-force/reading-stone PR #71 (.github/workflows/name-guard.yml:63).
