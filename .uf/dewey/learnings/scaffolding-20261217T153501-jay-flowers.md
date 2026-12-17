---
tag: scaffolding
author: jay-flowers
category: gotcha
created_at: 2026-12-17T15:35:01Z
identity: scaffolding-20261217T153501-jay-flowers
tier: draft
as_of: "reading-stone@83d979ee8af7f70154179adf29d9a5d294279812"
---

Files deployed by a scaffold tool are tool-owned: toolkit-scaffold PRs rewrite them to match the tool's release, so local edits create drift the next scaffold overwrites. reading-stone's .github/workflows/dewey-distill.yml.example is re-deployed from unbound-force/dewey's template on every dewey bump (reading-stone PRs #22 and #25), which means a name scrubbed only in the local copy is reintroduced by the next scaffold — the scrub is not durable. Durable edits to tool-owned files must land in the tool's upstream template; repo-owned copies (the live dewey-distill.yml, "this file is the opt-in," which never appears in scaffold file lists) are safe to edit locally.
