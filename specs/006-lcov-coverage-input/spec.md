# Feature Specification: lcov Coverage Input for the `coverage` Method

**Feature Branch**: `006-lcov-coverage-input`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "reading-stone's `coverage` method reads lcov (`coverage/lcov.info`) in addition to Istanbul JSON, so Gaze reports CRAP and GazeCRAP for bun:test and node:test projects without adding c8."

**Originating context**: Gaze + reading-stone should score the maintainer's OpenCode plugin repositories out of the box. Five of seven use `bun:test`, one `node:test`, one vitest. Bun's coverage writes only lcov (`bun test --coverage --coverage-reporter=lcov` → `coverage/lcov.info`: root-relative `SF`, `DA` line records, `LF`/`LH`/`FNF`/`FNH` totals, no `FN`/`FNDA`). reading-stone 0.2.2 reads only Istanbul `coverage/coverage-final.json`, so each such repository needs c8 today. Trials with gaze 2.7.0 and reading-stone 0.2.2: a c8-instrumented repository scored 306 functions; a `bun:test` repository's 44 tests all mapped through `gaze quality`, so test mapping needs no change. Companion Gaze issues: [unbound-force/gaze#466](https://github.com/unbound-force/gaze/issues/466) (the Node scaffold picks the coverage step by runner — depends on this change), [#467](https://github.com/unbound-force/gaze/issues/467) (scaffold installs reading-stone globally at a pin), [#468](https://github.com/unbound-force/gaze/issues/468) (analyzer-wide exclude globs).

**Amends**: spec 002 FR-023, FR-024, FR-025 (including its Constitution Principle V conflict-resolution record), FR-026, Assumption 5, and `specs/002-analysis-engine/contracts/coverage.md`. The amended texts are restated in full below (FR-001–FR-004) and in [contracts/coverage.md](contracts/coverage.md); the Istanbul behavior they already pin is unchanged except where a requirement says otherwise.

## Clarifications

### Session 2026-12-03

- Q: When both `coverage/coverage-final.json` and `coverage/lcov.info` exist, which is read? → A: Istanbul JSON, always. It carries statement spans and function maps; lcov carries line counts only. lcov is read only when the Istanbul artifact is **absent** (no directory entry at that path). A present-but-unusable Istanbul artifact (unreadable, symlink, oversized, unparseable, structurally invalid) degrades along the Istanbul ladder exactly as today — no fallback to lcov — so one request is always answered from exactly one artifact and the outcome never depends on a second file's health.
- Q: Where do function boundaries come from for lcov, given Bun omits `FN`/`FNDA` and node:test includes them? → A: From reading-stone's own extraction table (spec 002 FR-007/FR-008) — the exact record set the `complexity` method reports for the same request. `FN`/`FNDA`/`FNF`/`FNH` are ignored in every emitter's output. This makes `function` and `start_line` identical to `complexity`'s `name` and `line`, which is the key Gaze joins coverage on (`(file, start_line)`), so the join is exact by construction.
- Q: How is a `DA` line attributed to functions, given lcov has no columns? → A: By line ownership (FR-002): a line belongs to every extraction record whose line range contains it, except a record for which the line is strictly interior to a nested record (after that nested record's first line and before its last). On lines with no nesting this is exactly the Istanbul innermost-enclosing rule; on a line that holds source of more than one function (a one-line nested function, a nested function's first or last line, two sibling records on one line) every function with source on that line receives the line's count. Constitution Principle II — ambiguity over omission: dropping the line from the enclosing function can drive a function that ran to 0%, while sharing it can only over-credit a nested one-line function whose count lcov cannot separate.
- Q: Truncated or oversized lcov — partial data or nothing? → A: Oversized (> 16 MiB): nothing, with the bounded reader's one existing diagnostic line — the file is never opened, identical to the Istanbul rung. Truncated (the final record has no `end_of_record`): partial — every complete record reports, the unterminated final record is dropped, and exactly one diagnostic line says so. lcov is a sequence of self-delimiting records, so a complete record's counts are trustworthy on their own; the dropped tail is named rather than silently scored.
- Q: What does a discovered source file with no coverage entry produce? → A: Nothing — no entry, in both formats, as the Istanbul path does today (it reports only document entries). Gaze's CRAP join (`lookupCoverage` in `internal/crap/analyze.go`) already treats a function with no coverage entry as 0% ("function was never executed"). lcov therefore behaves identically and no protocol or Istanbul change is needed; "absent means 0%" is already Gaze's rule, applied on Gaze's side.
- Q: `covered_stmts`/`total_stmts` under lcov? → A: They count executable lines (the `DA` lines attributed to the function), the same line-as-statement proxy coverage.py and Go cover profiles feed Gaze. Gaze's scoring reads only `percentage`. The wire shape is unchanged.

## User Scenarios & Testing *(mandatory)*

### User Story 1 — CRAP for a bun:test project from `coverage/lcov.info` (Priority: P1)

As Gaze, when I send a `coverage` request for a project whose test run wrote only `coverage/lcov.info` (Bun's lcov reporter), I receive one entry per extracted function of every covered source file, with line-based coverage counts, so CRAP and GazeCRAP score the project without the maintainer adding c8.

**Why this priority**: This is the whole feature — five of the seven target repositories produce only lcov.

**Independent Test**: A fixture tree with `src/math.ts` and a hand-authored Bun-shaped `coverage/lcov.info` (root-relative `SF`, `DA`, `LF`/`LH`, `FNF`/`FNH`, no `FN`/`FNDA`); `coverage` returns the exact entries, and their `(file, function, start_line)` tuples equal `complexity`'s `(file, name, line)` tuples for the same file.

**Acceptance Scenarios**:

1. **Given** a root with `coverage/lcov.info` and no `coverage/coverage-final.json`, **When** `coverage` is called, **Then** each extraction record of each covered, in-scope source file yields one entry: `function` = record name, `start_line` = record line, `end_line` = record end line, `covered_stmts` = attributed `DA` lines with count > 0, `total_stmts` = attributed `DA` lines, `percentage` = `(covered * 100) / total`, exactly `0` when `total_stmts` is 0.
2. **Given** a Bun-shaped lcov with no `FN`/`FNDA` records and a node:test-shaped lcov carrying `FN`/`FNDA` records over the same source, **When** `coverage` is called for each, **Then** both yield identical entries — `FN*` records are ignored.
3. **Given** `SF` paths that are root-relative (Bun), absolute under the root (node:test), or absolute under the request's un-realpathed root spelling, **When** `coverage` is called, **Then** each resolves to the same root-relative file; an `SF` outside the root is skipped.
4. **Given** the same tree and the same `coverage/lcov.info`, **When** `coverage` is called twice, **Then** the responses are byte-identical and ordered by `(file, start_line, function)`.
5. **Given** a `coverage` request with `patterns`, **When** handled from lcov, **Then** entries are limited to the in-scope files by the FR-001 prefix rules, exactly as `complexity` limits records.

### User Story 2 — Line ownership on lines shared by more than one function (Priority: P1)

As a maintainer reading a CRAP report, I need each function's line coverage to reflect the lines holding that function's code, including lines shared with a nested or sibling function, so that a function that ran is never scored 0% because its only body line also starts a nested function.

**Why this priority**: lcov has no columns. Without a pinned rule, single-line and nested functions — common in plugin code (`export const handler = async (e) => ...`) — would score arbitrarily.

**Independent Test**: The FR-002 normative fixtures run as a golden suite.

**Acceptance Scenarios** *(values are normative; FR-002)*:

1. **Simple** — `function a` on lines 1–3 with `DA:1,1`, `DA:2,1`, `DA:3,0` → `a`: covered 2, total 3, percentage `66.66666666666667`.
2. **Nested, multi-line** — `outer` on lines 1–6, `const inner = () => {` on line 2 through `};` on line 4, `return inner();` on line 5; `DA:2,1`, `DA:3,0`, `DA:5,1` → `outer`: lines 2 and 5, covered 2/2 (100); `inner`: lines 2 and 3, covered 1/2 (50). Line 3 is strictly interior to `inner` and belongs to `inner` only.
3. **One line, two records** — `export function outer() { const inner = () => 1; return inner(); }` on line 1 with `DA:1,1` → `outer` 1/1 and `inner` 1/1.
4. **Unextracted callback** — `return xs.map((x) => x * 2);` on line 2 inside `f` (lines 1–3), `DA:2,1` → `f` owns line 2; the callback is not an extraction record (spec 002 FR-009) and yields no entry.
5. **Siblings on one line** — `export const ops = { inc: (n) => n + 1, dec: (n) => n - 1 };` with `DA:1,0` → `inc` 0/1 and `dec` 0/1.
6. **Module-level lines** — a `DA` line inside no record's range is attributed to nothing.

### User Story 3 — Degradation and tolerance for lcov (Priority: P2)

As Gaze, I receive empty or partial coverage — never a JSON-RPC error — when the lcov artifact is missing, oversized, truncated, or malformed, with one stderr line wherever data was dropped for a reason the user can fix.

**Why this priority**: Correctness of the happy path (US1/US2) comes first; the ladder mirrors the existing Istanbul one.

**Independent Test**: Fixture trees for every row of FR-003's table, asserting the entries and the exact stderr lines.

**Acceptance Scenarios**:

1. **Given** neither artifact exists, **When** `coverage` is called, **Then** the result is `{"functions": []}` with exactly one stderr line naming both paths.
2. **Given** `coverage/lcov.info` larger than 16 MiB, **When** `coverage` is called, **Then** the result is `{"functions": []}` with the bounded reader's single `exceeds 16 MiB size limit` line.
3. **Given** an lcov whose final record lacks `end_of_record`, **When** `coverage` is called, **Then** all complete records report, the unterminated record does not, and exactly one stderr line reports the unterminated final record.
4. **Given** an lcov in which one record holds a malformed `DA` line, **When** `coverage` is called, **Then** that record is skipped and the other records report (per-record tolerance).
5. **Given** a non-empty lcov with no conforming record, **When** `coverage` is called, **Then** the result is empty with one stderr line `reading-stone: skipping coverage/lcov.info: no conforming records`.
6. **Given** both `coverage/coverage-final.json` and `coverage/lcov.info`, **When** `coverage` is called, **Then** only the Istanbul artifact is read — including when it is invalid.

### Edge Cases

- **Duplicate `SF` records for one file** (concatenated lcov from several runs, or relative and absolute spellings of one path): merged — the union of `DA` lines, a line covered if any of its counts is > 0, counted once in the total.
- **Repeated `DA` for one line inside one record**: the same merge rule.
- **`DA` with a checksum field** (`DA:<line>,<count>,<checksum>`): accepted; the checksum is ignored.
- **`SF` naming a file outside the source arm** (a test file, a generated file, a file under an excluded directory): no entries — extraction records exist only for the source arm, the set `complexity` reports.
- **`SF` naming a file with no extraction records, or a file that no longer exists on disk**: no entries, silently (unlike Istanbul, lcov cannot report a function without source to extract it from).
- **`DA` line numbers beyond the file's length**: attributed to nothing.
- **CRLF line endings, blank lines, `TN:` lines, lines outside any record, and unknown record types** (`VER`, `FN`, `FNDA`, `FNF`, `FNH`, `BRDA`, `BRF`, `BRH`, `LF`, `LH`): accepted and ignored.
- **An empty `coverage/lcov.info`**: `{"functions": []}`, silent — no records, but nothing failed (the Istanbul `{}` precedent).
- **A function inside a covered file with no attributed `DA` lines**: one entry with `total_stmts` 0 and `percentage` 0 (the Istanbul empty-body precedent).
- **Two records starting on one line** (US2 scenario 3): both entries are emitted; Gaze's `(file, start_line)` join keeps only one of them (a Gaze-side limitation already present for `complexity`; not changed here).

## Requirements *(mandatory)*

Requirements are numbered FR-001 through FR-009. FR-001–FR-004 restate spec 002 FR-023–FR-026 as amended; spec 002's texts are updated to point here during implementation (FR-008).

**Artifact selection and attribution**

- **FR-001** *(amends spec 002 FR-023)*: The coverage parser MUST select its artifact by presence: when a directory entry exists at `<root>/coverage/coverage-final.json`, it MUST read that Istanbul document exactly as spec 002 FR-023 pins (statement attribution to the innermost `fnMap` function; unchanged); otherwise, when one exists at `<root>/coverage/lcov.info`, it MUST read that lcov document. Only one artifact is read per request. For lcov, the functions MUST be the extraction records the `complexity` method reports for the same `root_path` and `patterns` (spec 002 FR-007/FR-008: the source arm, pattern-filtered), and only `SF`, `DA`, and `end_of_record` lines carry meaning; `FN`, `FNDA`, `FNF`, `FNH`, and all other record types MUST be ignored.
- **FR-002** *(line ownership — lcov attribution)*: For each `DA` line `L` of a file, the owners of `L` are every extraction record `R` of that file whose line range `[R.line, R.end_line]` contains `L`, excluding each `R` that contains a nested record `N` (a record whose source range lies strictly within `R`'s) with `N.line < L < N.end_line`. `covered_stmts` counts the owned lines whose merged count is > 0; `total_stmts` counts all owned lines; `percentage` is `(covered_stmts * 100) / total_stmts`, exactly `0` when `total_stmts` is 0. On lines without nesting this is the Istanbul innermost rule; the US2 scenarios are its normative fixtures.

**Result shape**

- **FR-003** *(amends spec 002 FR-024)*: The `coverage` result MUST be `{"functions": [...]}` with entries carrying exactly `file`, `function`, `start_line`, `end_line`, `covered_stmts`, `total_stmts`, and `percentage`. From Istanbul, `function`/`start_line`/`end_line` are the `fnMap` name, `decl.start.line`, and `loc.end.line` (unchanged). From lcov, they are the extraction record's name, line, and end line, and `covered_stmts`/`total_stmts` count executable lines. Document paths (Istanbul keys, lcov `SF` values) MUST resolve root-relative or absolute against either spelling of the analysis root (the realpath and the request's cwd-resolved form); paths under neither MUST be skipped. `patterns` filter entries by the FR-001 prefix rules. Entries MUST be ordered by `(file, start_line, function)`, and repeated requests MUST be byte-identical. Discovered files absent from the artifact produce no entries in either format.

**Degradation**

- **FR-004** *(amends spec 002 FR-025 and FR-026, including the Principle V conflict-resolution record)*: No artifact condition is a JSON-RPC error. Reading-stone never runs the analyzed project's tests and never collects coverage; it consumes the pre-existing artifact — Istanbul JSON or lcov — the project's own test run produced, and reports empty coverage when neither exists. Reading the lcov path parses the analyzed sources statically (the same extraction `complexity` performs) and never executes them. This remains the constitution's required record resolving the protocol's "the analyzer is responsible for running tests and collecting coverage internally" wording against Principle V. The lcov ladder MUST be:

  | Condition | Result | stderr |
  |---|---|---|
  | neither artifact present | `[]` | one line naming both paths |
  | lcov skipped by the bounded reader (unreadable, symlink, not a regular file, > 16 MiB, invalid UTF-8) | `[]` | the reader's one line |
  | empty lcov, or only lines outside records | `[]` | none |
  | non-empty lcov with records, none conforming | `[]` | `reading-stone: skipping coverage/lcov.info: no conforming records` |
  | a non-conforming record (malformed `DA`, empty `SF`, a new `SF` before `end_of_record`) | that record skipped; the rest report | none |
  | final record without `end_of_record` | that record dropped; the rest report | `reading-stone: skipping coverage/lcov.info: unterminated final record` |
  | a file over the record caps or the attribution work budget | that file skipped | the existing per-file lines (spec 002 contract) |

  A conforming `DA` line is `DA:<line>,<count>` or `DA:<line>,<count>,<checksum>`, where `<line>` is a positive decimal integer and `<count>` a non-negative decimal integer, both safe integers. The Istanbul ladder (spec 002 FR-025/FR-026 and its contract) is unchanged.

**Bounds**

- **FR-005**: lcov parsing MUST stay within the existing coverage bounds: the 16 MiB read cap on the artifact; per merged file, at most 50,000 distinct `DA` lines and 5,000 records (the existing per-entry caps); and the shared document-level attribution work budget of 25,000,000 (`DA` lines × records, summed over files), skipping with the existing diagnostic lines. Source files are read and parsed only through the shared analysis pipeline's bounded reads and AST depth budget. When the lcov document yields no conforming record, the analysis pipeline MUST NOT be started.

**Protocol and capability**

- **FR-006**: The `coverage` wire contract (params, result shape, error table) and the `initialize` capabilities MUST NOT change. No new `framework` values are introduced.

**Bookkeeping and quality**

- **FR-007**: The README's coverage-semantics text, the empty-coverage guidance, and the per-request cost note MUST describe both artifacts, the precedence rule, line-based lcov counts, and that the lcov path runs the analysis pipeline. The quickstart in the README (if it names the Istanbul reporter) MUST name the lcov route for Bun and node:test.
- **FR-008**: spec 002's FR-023–FR-026, Assumption 5, and `contracts/coverage.md` MUST each carry a pointer to this spec's amended text, landed with the implementation so `main` never documents behavior it does not have.
- **FR-009**: CI gates MUST pass unchanged: `npx biome check src/ tests/`, `npm run build`, `npx vitest run --coverage` at the protected 85% thresholds. Coverage strategy (Constitution Principle IV): unit suites for the lcov record parser (every FR-004 row and Edge Case), the FR-002 normative fixtures, artifact selection, path resolution, merge rules, and bounds; a `complexity` parity assertion (lcov entries' `(file, function, start_line)` equal `complexity`'s `(file, name, line)` for covered files); server-level golden responses for an lcov-backed `coverage` request.

## Key Entities

- **LcovRecord** *(internal)*: one `SF` … `end_of_record` block — the `SF` path and its `DA` line → count pairs.
- **LineCoverage** *(internal)*: per root-relative file, the merged map from line number to "covered" (any count > 0), built from every conforming record that resolves to that file.
- **CoverageEntry** *(wire, unchanged)*: `file`, `function`, `start_line`, `end_line`, `covered_stmts`, `total_stmts`, `percentage`.

## Success Criteria

- **SC-001**: Against a hand-authored Bun-shaped lcov fixture, `coverage` returns exactly the expected entries, and every entry's `(file, function, start_line)` matches a `complexity` entry's `(file, name, line)`.
- **SC-002**: Every US2 normative fixture produces its pinned counts and percentages.
- **SC-003**: Every FR-004 ladder row and Edge Case produces its pinned result and stderr lines; none produces a JSON-RPC error.
- **SC-004**: All existing Istanbul coverage tests pass unmodified, except the absent-artifact diagnostic text (now naming both paths).
- **SC-005**: Run by hand against one of the target `bun:test` repositories with gaze 2.7.1 and a locally built reading-stone, `gaze crap` reports non-zero line coverage for covered functions with no c8 in the repository (recorded in the PR, not a CI gate).
- **SC-006**: All protected CI gates pass.

## Assumptions

1. **Bun and node:test lcov line numbers are source lines.** Bun runs TypeScript natively and reports coverage against the original file; node:test's type stripping preserves positions. reading-stone applies no source maps.
2. **lcov location is fixed** at `<root>/coverage/lcov.info` — Bun's and c8's default, and the path node:test users write with `--test-reporter-destination`. Not configurable in protocol v1.2.0.
3. **Functions come from extraction, not the artifact.** This is the one structural difference from the Istanbul path, and it is what makes Gaze's `(file, start_line)` join exact. Unextracted function-likes (call-argument callbacks, IIFEs) fold into their enclosing record, as they do for `analyze` and `complexity`.
4. **Line-level ambiguity is accepted.** lcov gives one count per line, so a nested function sharing a line with its parent receives that line's count even if only the parent ran (FR-002). This is documented, not corrected.
5. **Gaze's join is unchanged.** Gaze maps coverage by `(file, start_line)` with a basename fallback and treats a missing entry as 0% (`internal/crap/analyze.go`, gaze v2.7.x). No Gaze change is required for this feature.
6. **Absent-file semantics are already uniform.** Neither path emits entries for files missing from the artifact; Gaze scores those functions at 0%. Changing that would be a change for both formats and the protocol, and is not proposed.

### Out of scope

- New `framework` values for `bun:test`/`node:test` (protocol surface; test mapping already works without them).
- Default excludes for `.opencode/` and other analyzer-wide globs ([unbound-force/gaze#468](https://github.com/unbound-force/gaze/issues/468)).
- Configurable artifact paths, Cobertura/Clover input, branch coverage (`BRDA`), and source-map remapping.
- Moving the Istanbul path onto extraction records (would make its join exact too, but changes existing output; a candidate follow-up).

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-12-03 | 1.0 | Initial draft with clarifications | speckit.specify + speckit.clarify (AI) |
