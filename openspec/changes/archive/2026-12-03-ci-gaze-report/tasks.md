# Tasks

## 1. Workflow

- [x] 1.1 `ci.yml`: the `test` job's Node 24 leg uploads `coverage/coverage-final.json` as the `coverage` artifact
- [x] 1.2 `ci.yml`: a `gaze` job (needs `test`, `contents: read`)
  - builds, downloads the coverage and fails if it's missing;
  - installs the pinned Gaze version (v2.5.0 here; moved to v2.7.0 in 3.1, and later to v2.7.1) and links `dist/main.js` as `gaze-analyzer-typescript`;
  - runs `gaze report ./src/... --analyzer gaze-analyzer-typescript --format=markdown`;
  - writes the report to the job summary and uploads it as the `gaze-report` artifact.

## 2. Gates

- [x] 2.1 `actionlint` passes on `ci.yml`; CI parity gates pass (`npm ci`, `npx biome check src/ tests/`, `npm run build`, `npx vitest run --coverage`)
- [x] 2.2 The `gaze` job passes on the PR and its summary shows the report with non-zero line coverage

## 3. AI report (Gaze v2.7.0)

- [x] 3.1 `ci.yml`: stage the coverage artifact so it keeps its `coverage/` prefix; the `gaze` job downloads it to the workspace root and moves to Gaze v2.7.0
- [x] 3.2 `ci.yml`: a `gaze-ai-report` job (needs `test`, `contents: read`) calls `reusable_gaze_ai_report.yml` at v2.7.0 pinned by SHA, with `analyzer: gaze-analyzer-typescript`, `packages: ./src/...`, `node-version: "24"`, setup `npm ci && npm run build && npm link`, and the `OPENCODE_CONFIG_CONTENT` secret; no thresholds
- [x] 3.3 `actionlint` and the CI parity gates pass; on the PR, `gaze` still reports non-zero line coverage and `gaze-ai-report` passes, skipping its report on the fork PR
