# Proposal

## Why

Reading Stone exists to let Gaze score TypeScript, but Gaze never runs on Reading Stone itself. Running it on every PR dogfoods the analyzer built from that PR. A bad analyzer change then fails its own report or visibly skews it, and reviewers see CRAP, contract coverage and docs on the code they're reviewing.

`gaze init` is already applied: the agents, commands and the registered `divisor-gaze-testing` reviewer are present, and Gaze v2.5.0 `gaze init --force` changes nothing. Gaze v2.7.0's reusable AI-report workflow supports TypeScript analyzers (unbound-force/gaze#375), and `gaze init --ci` scaffolds a caller for it here. That workflow needs the `opencode-config` secret, which GitHub withholds from fork PRs, where it skips the whole report. Every Reading Stone PR comes from a fork, so the report-only job stays in this repository (#40) and the AI report is added alongside it.

## What Changes

- `ci.yml`: the `test (24)` leg uploads `coverage/coverage-final.json` as an artifact.
- A new `gaze` job, which needs `test`:
  - builds Reading Stone and downloads that coverage, failing if the file is missing;
  - installs the pinned Gaze version (v2.5.0 at first; v2.7.0 with the AI report, then v2.7.1, which fixed unset thresholds in the reusable workflow, unbound-force/gaze#458);
  - puts the built `dist/main.js` on PATH as `gaze-analyzer-typescript`;
  - runs `gaze report ./src/... --analyzer gaze-analyzer-typescript --format=markdown`;
  - writes the report to the job summary and uploads it as an artifact.
- Report-only: no thresholds, no AI adapter, no secrets.
- The coverage artifact keeps its `coverage/` prefix, the layout Gaze's reusable workflow downloads into the workspace root.
- A new `gaze-ai-report` job, which needs `test`, calls `unbound-force/gaze/.github/workflows/reusable_gaze_ai_report.yml` at v2.7.0 (pinned by commit SHA) with that coverage. It sets up the analyzer with `npm ci && npm run build && npm link` and passes the `OPENCODE_CONFIG_CONTENT` secret. Report-only, like the `gaze` job: no thresholds.

## Capabilities

### New Capabilities

- `ci`: the CI workflow's Gaze self-report.

### Modified Capabilities

None.

## Impact

- **Files:** `.github/workflows/ci.yml` only.
- **Run time:** two more jobs. The `gaze` job takes about 2 minutes (install, build, Gaze install, a 17-second report). `gaze-ai-report` takes a minute where it skips, longer where it runs the AI report.
- **Secrets:** a maintainer stores `OPENCODE_CONFIG_CONTENT` in the repository. Until then, and on every fork PR, `gaze-ai-report` skips its report and passes. Each run that has the secret (pushes to `main`, same-repository branches) spends LLM tokens.
- **Release:** neither Gaze job is in `release.yml`'s `ci_checks`; releases still require only `test (22)` and `test (24)`.
- **Required check:** neither Gaze job is in `ci-ok`'s `needs`. A failing Gaze job shows red on the PR but doesn't block merge; only `CI OK` is required.
- **Gaze protocol contract and package contents:** unchanged.

## Constitution Alignment

- **I. Protocol Fidelity: PASS.** Gaze consumes Reading Stone's protocol responses on every PR, so a protocol regression fails the job.
- **II. Detection Accuracy: N/A.** No detection code changes.
- **III. TypeScript-Native Analysis: N/A.** No analysis code changes.
- **IV. Testability: PASS.** The CI parity gates are unchanged. The new job adds an end-to-end protocol check of the built analyzer.
- **V. Analysis Safety: PASS.**
  - No new npm dependencies.
  - Gaze is installed by an exact module version, verified by the Go checksum database.
  - The analyzer reads the repository's own sources statically, and both jobs hold only `contents: read`.
  - The AI report hands Reading Stone's own report to opencode, with the job token unset and credentials not persisted, in Gaze's reusable workflow. Analyzed code is never executed.
