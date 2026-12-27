---
tag: release-pipeline
author: jay-flowers
category: gotcha
created_at: 2026-12-27T22:17:09Z
identity: release-pipeline-20261227T221709-jay-flowers
tier: draft
as_of: "reading-stone@869631096ac42038e10e009fd6a97a248802870e"
---

Promoting a CI job to a required gate (adding it to ci-ok's needs) enforces it at merge time only. Release-time enforcement runs through a separate allowlist: the shared ship npm-release preflight verifies exactly the check names listed in release.yml's ci_checks input on main HEAD before creating the tag — never the workflow's overall conclusion — and the stage-time rerun list is a separate commands input. Any job that becomes required must be added to ci_checks in the same change that makes it required. reading-stone issue #40 recorded the condition ("add the job's check name to ci_checks in release.yml only if it becomes required") and the gaze-gate change (PR #84) initially missed it: ci_checks still named only the test matrix legs, so a gate-red, test-green main HEAD could pass preflight and be tagged for npm release. Two accompanying details: the check name must report on every main push (it does when the job runs on push events), and the release spec's preflight scenario names the exact check strings, so a ci_checks change needs a matching spec delta.
