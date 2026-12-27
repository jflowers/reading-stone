---
tag: gaze-ci-gates
author: jay-flowers
category: pattern
created_at: 2026-12-27T21:57:33Z
identity: gaze-ci-gates-20261227T215733-jay-flowers
tier: draft
as_of: "reading-stone@cc709a7a1a869cfeb38267ff54f8f03f45dc6e8c"
---

A CI gate over `gaze crap` must validate the measurement before trusting its exit status: assert `.summary.total_functions > 0`, `.summary.avg_line_coverage > 0`, and that `.summary.gaze_crapload` is a number. gaze writes its JSON summary even when a limit fails, so the fields are inspectable first; an analyzer that read no coverage scores every function at 0% line coverage (the gate then fails for the wrong reason), and a missing GazeCRAPload makes --max-gaze-crapload a no-op. reading-stone's gaze-gate job (PR #84) is the reference pattern: capture the exit status with set +e, run the three jq validations with ::error:: annotations, tee a one-line score summary to GITHUB_STEP_SUMMARY, then propagate the status.
