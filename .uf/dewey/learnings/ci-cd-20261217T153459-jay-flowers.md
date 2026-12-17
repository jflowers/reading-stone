---
tag: ci-cd
author: jay-flowers
category: pattern
created_at: 2026-12-17T15:34:59Z
identity: ci-cd-20261217T153459-jay-flowers
tier: draft
as_of: "reading-stone@83d979ee8af7f70154179adf29d9a5d294279812"
---

A CI check workflow blocks nothing until the default-branch ruleset lists it as a required check, and that wiring lives outside any diff. In the unbound-force/zero-dot-force fleet, Dependabot PRs and toolkit-scaffold PRs merge automatically "once main's required checks pass," so a failing non-required check is invisible to the merge decision — the guard runs advisory-only. reading-stone's dewey-distill.yml shows the fleet's established remedy: an "Adoption prerequisites" header block that records the once-per-repo settings step (labels, ruleset id 26764121) next to the workflow that depends on it. New gating workflows should ship with that same header note naming the ruleset step, otherwise the enforcement half of the gate silently never happens.
