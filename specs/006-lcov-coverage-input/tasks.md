---
description: "Task list for lcov coverage input"
---

# Tasks: lcov Coverage Input for the `coverage` Method

**Input**: Design documents from `/specs/006-lcov-coverage-input/` — spec.md, plan.md, research.md, data-model.md, contracts/coverage.md, quickstart.md.

**Tests**: REQUIRED (Constitution Principle IV; spec FR-009). Test tasks come first in each story and MUST fail before the paired implementation lands.

**Organization**: US1 (lcov end-to-end, P1) is the MVP and lands the parser, selection, and the entry with the simple ownership case; US2 (P1) pins line ownership on shared lines; US3 (P2) completes degradation and bounds. Spec artifacts are committed before any implementation commit (AGENTS.md ordering constraint).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US3; setup, foundational, and polish tasks carry none

---

## Phase 1: Setup

- [x] T001 Verify the baseline: `npm ci`, `npx biome check src/ tests/`, `npm run build`, `npx vitest run --coverage` all pass (CI parity gate; derive from `.github/workflows/ci.yml`)

---

## Phase 2: Foundational — the lcov parser

**Purpose**: a pure parser every story uses.

- [x] T002 [P] Create tests/lcov.test.ts (data-model.md LcovRecord grammar; FR-001, FR-004): `parseLcov(text)` returns `{records, recordCount, unterminated}`; `SF`/`DA`/`end_of_record` parsed; `DA` with checksum accepted; `DA` line `0`, negative, non-digit, or beyond `Number.MAX_SAFE_INTEGER` and count non-digit → record non-conforming; empty `SF` → non-conforming; `SF` inside an open record → previous record non-conforming, new one opens; EOF with an open record → `unterminated: true`, record excluded; CRLF handled; blank, `TN`, `VER`, `FN`, `FNDA`, `FNF`, `FNH`, `BRDA`, `BRF`, `BRH`, `LF`, `LH`, unknown lines ignored; `DA`/`end_of_record` outside a record ignored; repeated `DA` for one line ORs coverage; `recordCount` counts opened records; empty text → zero records
- [x] T003 Create src/lcov.ts — `parseLcov` per T002 (pure, no I/O, no regex backtracking hazards: anchored digit-only patterns), with module and function doc comments citing spec 006 FR-001/FR-004 and research R2/R5

**Checkpoint**: parser green in isolation.

---

## Phase 3: User Story 1 — CRAP for a bun:test project from `coverage/lcov.info` (P1) 🎯 MVP

**Goal**: `coverage` answers from lcov when no Istanbul artifact exists.

**Independent Test**: spec US1 Independent Test.

### Tests (write first; must fail)

- [x] T004 [P] [US1] Extend tests/coverage.test.ts — selection and lcov end-to-end (FR-001, FR-003; US1 scenarios 1–5; SC-001): selection matrix — Istanbul only (unchanged results), lcov only (lcov entries), both (Istanbul wins, including an invalid `{"statementMap": ` Istanbul document next to a valid lcov → `[]` with no lcov entries), neither (`[]` + exactly the line `reading-stone: no coverage artifact (coverage/coverage-final.json or coverage/lcov.info)`); Bun-shaped and node:test-shaped (`FN`/`FNDA` present) lcov over the same source yield identical entries; `SF` relative, absolute under the realpath root, absolute under a symlinked root spelling, and outside the root (skipped); duplicate `SF` records and relative+absolute spellings of one file merge; `patterns` limit files exactly as `complexity`; `SF` naming a test file or a nonexistent file → no entries, silent; a covered file's record with no owned lines → `total_stmts` 0, `percentage` 0; ordering `(file, start_line, function)` and byte-identical repeat runs; **parity**: for every lcov-covered file, the set of `(file, function, start_line)` equals `complexity`'s `(file, name, line)` set for that file
- [x] T005 [P] [US1] Extend tests/server.test.ts — a golden byte-identical `coverage` response over an lcov-only fixture tree through `drive()`, request id echoed, `{"functions": [...]}` envelope

### Implementation

- [x] T006 [US1] Modify src/coverage.ts — artifact selection (research R3/R7): `lstat` probes under the realpath root, `ENOENT`-only absence; Istanbul branch is the existing code path unchanged; neither → one diagnostic line, `[]`. Update the module header's consumption / degradation text to name both artifacts (FR-004)
- [x] T007 [US1] Modify src/coverage.ts — lcov branch: `readBounded` the artifact; `parseLcov`; resolve each record's `SF` with `containedRelativePath`; merge per file; if no conforming record return `[]` before starting the pipeline (FR-005); else `prepareAnalysis(rootPath, patterns, stderr)`, group records by `relPath`, compute ownership (FR-002), build `CoverageEntry` values (`function` = name, `start_line` = line, `end_line` = line of `node.getEnd()`), sort, serialize; dispose a program-mode context in `finally`
- [x] T008 [US1] Run the US1 suites and the existing Istanbul suites; the only pre-existing test allowed to change is any assertion on the absent-artifact diagnostic text (SC-004)

**Checkpoint**: an lcov-only project gets per-function coverage.

---

## Phase 4: User Story 2 — Line ownership on shared lines (P1)

**Goal**: pin FR-002 on every shared-line shape.

### Tests (write first; must fail where T007's first cut differs)

- [x] T009 [US2] Extend tests/coverage.test.ts — the FR-002 normative fixtures as golden values (spec US2 scenarios 1–6; contracts/coverage.md table; SC-002): simple 2/3 → `66.66666666666667`; nested multi-line `outer` 2/2 = 100 and `inner` 1/2 = 50; one-line `outer` 1/1 and `inner` 1/1; unextracted `map` callback folds into `f`, no callback entry; siblings `inc` 0/1 and `dec` 0/1; module-level `DA` line owned by nothing; plus a three-level chain (`a` ⊃ `b` ⊃ `c`, a line strictly interior to `b` and the first line of `c` → owned by `b` and `c`, not `a`)

### Implementation

- [x] T010 [US2] Finalize the ownership computation in src/coverage.ts to satisfy T009 — nesting by strict `getStart()`/`getEnd()` offset containment, exclusion only for lines strictly interior to a nested record; document the rule and its over-credit trade-off (spec Assumption 4) in the function's doc comment

**Checkpoint**: ownership pinned.

---

## Phase 5: User Story 3 — Degradation and tolerance for lcov (P2)

### Tests (write first; must fail)

- [x] T011 [US3] Extend tests/coverage.test.ts — the FR-004 lcov ladder end-to-end with exact stderr lines (US3 scenarios 1–6; SC-003): lcov > 16 MiB → `[]` + the reader's size line only; symlinked lcov → `[]` + reader line; invalid UTF-8 → `[]` + reader line; empty lcov → `[]`, silent; records present, none conforming → `[]` + `reading-stone: skipping coverage/lcov.info: no conforming records`, and the analysis pipeline is not started; one malformed record among good ones → good ones report, silent; unterminated final record → earlier records report + `reading-stone: skipping coverage/lcov.info: unterminated final record`; a file over 50,000 distinct `DA` lines or 5,000 records → that file skipped with `coverage record budget exceeded`; work budget exhaustion → `attribution work budget exceeded`, later smaller files still report, charged in sorted `relPath` order

### Implementation

- [x] T012 [US3] Complete src/coverage.ts's lcov branch for T011: zero-conformance and unterminated diagnostics, per-file caps and the shared work budget with the existing diagnostic strings, deterministic charge order

**Checkpoint**: every ladder row pinned; no JSON-RPC error from any artifact condition.

---

## Phase 6: Polish & bookkeeping

- [ ] T013 [P] Update README.md (FR-007): the "Coverage semantics" bullet names both artifacts, Istanbul precedence, line-based lcov counts, and that the lcov path runs the analysis pipeline; the per-request cost bullet no longer calls every `coverage` request cheap; the empty-coverage paragraph names `bun test --coverage --coverage-reporter=lcov` and node:test's lcov reporter alongside the Istanbul reporter; the read-don't-run paragraph names lcov
- [ ] T014 [P] Update specs/002-analysis-engine/spec.md FR-023–FR-026 and Assumption 5, and specs/002-analysis-engine/contracts/coverage.md, each with a one-line "Amended by spec 006 (lcov input)" pointer to specs/006-lcov-coverage-input/ (FR-008)
- [ ] T015 [P] Update AGENTS.md project structure: add `src/lcov.ts` (lcov tracefile parser) and describe `src/coverage.ts` as the Istanbul + lcov coverage parser; "Coverage data parsing" responsibility unchanged
- [ ] T016 Run quickstart.md steps 1–5 against the built server and confirm the expected output; run step 6 (SC-005) against one target `bun:test` repository with gaze 2.7.1 and record the result in the implementation PR description
- [ ] T017 CI parity gate: `npx biome check src/ tests/`, `npm run build`, `npx vitest run --coverage` at the protected 85% thresholds (SC-006) — never lower a gate
- [ ] T018 Run `uf.review-council` before opening the implementation PR (AGENTS.md Review Council Gate)

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → Polish.
- T002/T003 block everything else. T004 and T005 run in parallel; T006 precedes T007.
- US2 and US3 both edit src/coverage.ts and tests/coverage.test.ts, so they run sequentially.
- T013, T014, T015 are file-disjoint and run in parallel after T012.

## Requirement Traceability

| Requirement | Tasks |
|---|---|
| FR-001 selection, records from extraction | T002–T004, T006, T007 |
| FR-002 line ownership | T009, T010 |
| FR-003 result shape, paths, ordering | T004, T005, T007 |
| FR-004 degradation, conflict record | T002, T003, T006, T011, T012 |
| FR-005 bounds, no pipeline on zero conformance | T007, T011, T012 |
| FR-006 wire/capabilities unchanged | T005, T008 |
| FR-007 README | T013 |
| FR-008 spec 002 pointers | T014 |
| FR-009 CI gates, coverage strategy | T001, T017 |

## Notes

- Mark each checkbox `- [x]` as its task completes, not in a batch.
- Implementation commits never include spec changes; T014 edits spec 002 in its own commit.
