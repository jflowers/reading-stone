# Implementation Plan: lcov Coverage Input for the `coverage` Method

**Branch**: `006-lcov-coverage-input` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-lcov-coverage-input/spec.md`

## Summary

`parseCoverage` gains a second artifact. It probes
`coverage/coverage-final.json` with `lstat`; when present it runs the
existing Istanbul path unchanged. Otherwise it probes
`coverage/lcov.info`, reads it through `readBounded`, parses `SF`/`DA`/
`end_of_record` records, merges them per root-relative file, and — only
if at least one record conformed — runs `prepareAnalysis` to get the
same extraction records `complexity` reports. Each `DA` line is
attributed by line ownership (spec FR-002) and every record of every
covered file yields one `CoverageEntry`. The wire shape, capabilities,
and error table do not change.

## Technical Context

**Language/Version**: TypeScript on Node.js 22+; `typescript` 7.0.2
native compiler (`typescript/unstable/*`), unchanged.

**Primary Dependencies**: none added (P5). lcov is a line-oriented text
format parsed with string operations.

**Storage**: N/A.

**Testing**: vitest + `@vitest/coverage-v8` at the protected 85%
thresholds. `tests/coverage.test.ts` gains lcov suites (or
`tests/lcov.test.ts` if the parser lands in its own module — see
Project Structure); `tests/server.test.ts` gains an lcov-backed golden
`coverage` response.

**Target Platform**: Gaze-spawned subprocess, JSON-RPC over stdio.

**Project Type**: library (language analyzer).

**Performance Goals**: the Istanbul path's cost is unchanged. The lcov
path costs one `prepareAnalysis` run (the same as `complexity`) plus a
linear pass over the lcov text and `O(lines × records)` per file within
the shared work budget.

**Constraints**: deterministic, byte-identical output (P1); no analyzed
code executed (P5); all reads through `safeio`.

**Scale/Scope**: plugin-sized repositories (tens of source files,
hundreds of functions) up to the existing reading-stone scale.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

1. **Protocol Fidelity — PASS.** The `coverage` request, result shape,
   field set, ordering, and error table are unchanged; the capability
   object is unchanged; no new `framework` values. `covered_stmts`/
   `total_stmts` carry executable-line counts under lcov — the same
   line-as-statement proxy coverage.py (snake-eyes) and Go cover
   profiles give Gaze; Gaze's scoring reads only `percentage`
   (research R1). Output is deterministic: records sort by
   `(file, start_line, function)`, lcov merge is order-independent.
2. **Detection Accuracy — PASS.** Line ownership (FR-002, research R4)
   never drops a line from a function with source on it, so no function
   that ran reports 0% for lack of columns (no false negatives); the
   possible over-credit of a nested function's boundary line is
   documented (Assumption 4). Functions come from the same extraction
   records `complexity` reports, so Gaze's `(file, start_line)` join is
   exact. Every data-dropping condition except silent per-record skips
   writes one stderr line.
3. **TypeScript-Native Analysis — PASS.** Function boundaries come from
   the TypeScript compiler's AST via the shared extraction table; no
   reimplementation. lcov parsing is format parsing, not TypeScript
   semantics.
4. **Testability — PASS.** The lcov parser is a pure function of text;
   ownership is a pure function of records and lines; the entry takes
   `(rootPath, patterns, stderr)` against fixture trees. Coverage
   strategy in FR-009 and the tasks below.
5. **Analysis Safety — PASS.** Consumption only — the FR-025 conflict
   record is restated in FR-004 to name lcov. The lcov artifact is
   untrusted: bounded read, strict decode, digit-only numeric fields
   checked as safe integers, per-file caps and the shared work budget,
   no recursion. Sources are read only through `prepareAnalysis`'s
   bounded reads and AST depth budget. No dependency added.

*Re-check after Phase 1 design*: PASS — data-model.md and the contract
add no violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/006-lcov-coverage-input/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R7
├── data-model.md
├── quickstart.md
├── contracts/
│   └── coverage.md      # amended coverage contract
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── coverage.ts      # (modified) artifact selection; Istanbul path unchanged;
│                    #   lcov entry: prepareAnalysis + ownership + entries
├── lcov.ts          # (new) pure lcov tracefile parser → records + diagnostics
└── analysis.ts      # (unchanged) prepareAnalysis reused
tests/
├── coverage.test.ts # (modified) selection, lcov end-to-end, ownership fixtures,
│                    #   complexity parity, bounds; absent-artifact diagnostic
├── lcov.test.ts     # (new) parser grammar, ladder rows, edge cases
└── server.test.ts   # (modified) lcov-backed golden coverage response
```

**Structure Decision**: the parser goes in a new flat module
`src/lcov.ts` (pure: `parseLcov(text) → {records, recordCount,
unterminated}`), keeping `src/coverage.ts` the single coverage entry
point and owner of attribution, containment, bounds, and serialization.
`tests/lcov.test.ts` mirrors it one-to-one (project convention). The
Istanbul functions in `src/coverage.ts` are not modified beyond moving
the `readBounded` call behind selection.

## Design notes

- **Selection** (research R3, R7): `lstat` each candidate under the
  realpath root; `ENOENT` (and only `ENOENT`) means absent. Any other
  `lstat` outcome selects that artifact and lets `readBounded` report
  its condition.
- **Pipeline start** (FR-005): parse lcov first; if `conformingCount`
  is 0 return `[]` (with the zero-conformance line when
  `recordCount > 0`) without calling `prepareAnalysis`.
- **Context lifetime**: as `computeComplexity` — dispose a program-mode
  context in `finally`.
- **End line**: line of `record.node.getEnd()`; nesting by
  `node.getStart()`/`getEnd()` offsets (research R6). Ownership per file
  sorts records by start offset and uses a stack, or the direct
  quadratic check within the work budget — implementer's choice, pinned
  by the same fixtures.
- **Containment**: reuse `containedRelativePath` (both root spellings).
- **Budgets**: reuse `MAX_STATEMENTS_PER_FILE_ENTRY`,
  `MAX_FUNCTIONS_PER_FILE_ENTRY`, `MAX_ATTRIBUTION_WORK` and their
  diagnostic strings; files are charged in sorted `relPath` order for
  determinism.
- **Diagnostics**: exactly the strings in contracts/coverage.md.

## Coverage strategy (Constitution Principle IV)

| Suite | Kind | Targets |
|---|---|---|
| `tests/lcov.test.ts` | unit | every grammar rule in data-model.md; every lcov ladder row that the parser decides; CRLF, checksum, duplicates, `SF` reopen, EOF-open record; 100% of `src/lcov.ts` branches |
| `tests/coverage.test.ts` (lcov) | unit/integration over fixture trees | selection matrix (json only / lcov only / both / neither / json invalid + lcov valid); US1 scenarios 1–5; US2 fixtures 1–6 as golden values; path forms (relative, absolute realpath, absolute logical, outside root); source-arm exclusion; missing source file; caps and work budget; `complexity` parity assertion; no `prepareAnalysis` when zero conforming (spied or proven by a tree whose pipeline would fail) |
| `tests/server.test.ts` | wire | byte-identical golden `coverage` response from an lcov fixture tree |

Overall thresholds stay at the protected 85%.

## Complexity Tracking

None.
