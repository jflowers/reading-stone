# Design

## Context

See `proposal.md`. Locally, Gaze v2.5.0 runs on Reading Stone with:

```bash
gaze report ./src/... --analyzer gaze-analyzer-typescript --format=markdown
```

All sections come back, in about 17 seconds. For `src/` it reports:
- 360 functions, 94.8% average line coverage;
- CRAPload 9;
- GazeCRAPload 165.

## Decisions

- **A job in `ci.yml`, not a separate workflow.** It reuses the test leg's coverage instead of running the suite again. It also runs on the same triggers and is cancelled with the rest of the run.
- **Coverage comes from `test (24)` as an artifact.** Reading Stone's `coverage` method reads `coverage/coverage-final.json`, which vitest's default v8 reporters write. Its paths are absolute runner paths, which match in the `gaze` job because both jobs check out to the same workspace.
- **Fail if the coverage file is missing.** Without the file, the report silently shows 0% line coverage and a wildly inflated CRAPload. The job checks for the file before running Gaze.
- **`./src/...`, not `./...`.** Discovery prunes only `node_modules`, `dist`, `build`, `coverage` and `.git`. The default pattern adds 645 scaffolded `.opencode/` plugin functions, which drags the numbers down: 1005 functions, 34% coverage, CRAPload 280. Changing discovery's exclusions is a separate change.
- **`--analyzer`, not `--language typescript`.** Gaze v2.5.0 doesn't honor `--language` alone (unbound-force/gaze#282).
- **The analyzer is the PR's own build.** `dist/main.js` (made executable; `tsc` doesn't set the bit) is symlinked into a PATH directory as `gaze-analyzer-typescript`. This avoids `npm link` and global installs.
- **Gaze is installed with `go install …/cmd/gaze@v2.7.0`.** That's an exact version, checked by the Go checksum database. Go 1.25 matches Gaze's `go.mod`. Bump the version by editing it.
- **Report-only.** Thresholds are governance values for a maintainer to choose. GazeCRAPload and contract coverage are too low to gate yet. The job fails only when Gaze or the analyzer fails.
- **The AI report is a second job, not a replacement.** Gaze's reusable workflow (v2.7.0, unbound-force/gaze#375) runs `gaze report --ai=opencode` only when the `opencode-config` secret is present. GitHub withholds secrets from fork PRs, and every Reading Stone PR comes from a fork, so replacing the `gaze` job would leave PRs with no report. The `gaze` job keeps reporting on every PR; `gaze-ai-report` adds the AI report on pushes to `main` and same-repository branches.
- **`gaze-ai-report` reuses the `test (24)` coverage.** It's a job in `ci.yml` calling the reusable workflow, not `gaze init --ci`'s standalone `gaze-ai-report.yml`. That file runs the tests a second time, with older action pins. The artifact is staged so it keeps its `coverage/` prefix: `upload-artifact` strips the common ancestor directory, and the reusable workflow downloads into the workspace root. The `gaze` job downloads to the root too.
- **The reusable workflow is pinned by commit SHA** (`7f39ed8…`, tag v2.7.0), like the ship workflows. Its `gaze-version` input is `v2.7.0`, the same Gaze as the `gaze` job.
- **The analyzer setup is `npm ci && npm run build && npm link`.** The reusable job runs on its own runner and checks out the same commit. `npm link` puts the package's `gaze-analyzer-typescript` bin on PATH with its exec bit set.

## Risks

- **Coverage file layout:** a change in vitest's or the v8 coverage provider's default reporters could stop writing `coverage-final.json`. The existence check turns that into a clear failure.
- **A missing secret on `main`:** the reusable workflow warns and passes, so the AI report silently never runs until a maintainer stores `OPENCODE_CONFIG_CONTENT`. The warning shows in the run's annotations.
- **Gaze bumps:** upgrading Gaze can change scores. Bump `GAZE_VERSION`, the reusable workflow's SHA and its `gaze-version` together. The job is report-only, so this shows up as a report change, not a failure.
