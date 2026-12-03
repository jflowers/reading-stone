# Research: lcov Coverage Input

**Feature**: [spec.md](spec.md) · **Date**: 2026-12-03

## R1: What Gaze does with coverage entries (and with their absence)

**Source**: `unbound-force/gaze` `internal/adapter/coverage.go` and
`internal/crap/analyze.go` (main, gaze v2.7.x).

- `ExternalLineCoverageProvider.Coverage` calls the `coverage` method
  and copies each entry into `crap.FuncCoverage` verbatim.
- `buildCoverMap` keys entries by `(File, StartLine)` (plus a
  `(basename(File), StartLine)` fallback map) and stores only
  `Percentage`. `covered_stmts`/`total_stmts`/`end_line`/`function` are
  not read by scoring.
- `computeScores` iterates the **complexity** entries and calls
  `lookupCoverage(stat, coverMap)`: exact `(file, line)`, then basename
  `(file, line)`, else **`0` — "No coverage data — function was never
  executed."**

**Decisions**:

1. A function with no coverage entry is already scored at 0% by Gaze.
   Neither reading-stone path needs to emit zero entries for files
   missing from the artifact; lcov matches the Istanbul path (no
   entries). No protocol change.
2. The join key is complexity's `line` = the extraction record's line.
   Istanbul entries use `fnMap.decl.start.line`, which usually but not
   always matches. Taking lcov functions from the extraction table
   makes `start_line` equal `complexity`'s `line` by construction.
3. Collisions: two complexity records on one line share one coverMap
   key. Gaze-side, pre-existing, unchanged.

## R2: lcov format as emitted by the target runners

Tracefile grammar (geninfo(1)): optional `TN:`; per source file a
record from `SF:<path>` to `end_of_record`, containing any of `FN`,
`FNDA`, `FNF`, `FNH`, `BRDA`, `BRF`, `BRH`, `DA:<line>,<count>[,<checksum>]`,
`LF`, `LH`; newer lcov adds `VER:` and `FNL`/`FNA`.

- **Bun** (`bun test --coverage --coverage-reporter=lcov`): writes
  `coverage/lcov.info`; `SF` root-relative; `DA`, `LF`/`LH`,
  `FNF`/`FNH`; no `FN`/`FNDA`. Test files are excluded by default.
- **node:test** (`--experimental-test-coverage --test-reporter=lcov
  --test-reporter-destination=coverage/lcov.info`): `SF` absolute;
  includes `FN`/`FNDA`/`BRDA`.
- **c8 / vitest `lcov` reporter**: writes both `lcov.info` and, when
  `json` is also enabled, `coverage-final.json`.

**Decision**: parse only `SF`, `DA`, `end_of_record`. `FN` cannot be
relied on (Bun) and, where present, duplicates information extraction
already has more precisely.

## R3: Artifact precedence

Options: (a) Istanbul when present, else lcov; (b) Istanbul when
*usable*, else lcov; (c) merge both.

**Decision**: (a), by directory-entry presence (an `lstat` that does not
fail with `ENOENT`). (b) makes the answer depend on the health of two
files and hides a broken Istanbul artifact behind a possibly stale
lcov; (c) mixes statement and line semantics in one response. A user
with a broken Istanbul artifact gets the existing Istanbul diagnostics
and can delete it.

## R4: Attribution without columns

Istanbul attribution assigns a statement to the innermost function by
`(line, column)` containment. lcov's `DA` has lines only.

Alternatives:

- **Pure innermost by line span** (tie → smallest column span): on
  `export function f() { const g = () => 1; return g(); }`, `g` wins
  line 1 and `f` has no lines → `f` 0% though it ran. Rejected
  (Principle II false negative on the exported function).
- **Enclosing-only on shared lines**: one-line nested functions get no
  lines → 0% though they may have run. Rejected for the same reason.
- **Line ownership (chosen)**: a line belongs to every record with
  source on it — every containing record except those for which the
  line is strictly interior to a nested record. Equals innermost on
  unshared lines; on shared lines both get the count. Cost: a nested
  function that never ran can be credited for a line its parent ran.
  Bounded to boundary lines of the nested function; its interior lines
  still show 0.

"Nested" is decided by character-offset containment of the record
nodes' source ranges (`getStart()`..`getEnd()`), strict, so siblings on
one line never exclude each other.

## R5: Truncation and size

`readBounded` refuses files > 16 MiB before opening (one diagnostic
line). A prefix read would need a new reader mode and would make the
result depend on emitter file order. **Decision**: keep the refusal —
nothing, one line (the existing reader line).

A final record lacking `end_of_record` signals an interrupted writer.
Records are self-delimiting, so earlier records are complete.
**Decision**: report complete records; drop the unterminated one; one
diagnostic line. A record cut by a new `SF:` mid-file is a
non-conforming record (silent per-record skip, the FR-026 precedent).

## R6: Where function records come from

`prepareAnalysis(rootPath, patterns, stderr)` (src/analysis.ts) already
walks the tree, classifies the source arm, applies `patterns`, pre-reads
through `readBounded`, bootstraps the program context (program or
parse-only), and extracts records sorted by `(relPath, line, name)` —
exactly what `computeComplexity` consumes. **Decision**: the lcov path
calls `prepareAnalysis` and disposes a program-mode context in
`finally`, as `computeComplexity` does. Parity with `complexity` is then
structural, `patterns` and discovery confinement come for free, and no
new read or parse path exists (Zero-Waste). The pipeline is started
only after the lcov text has yielded at least one conforming record
(FR-005).

The record's end line is the line of `record.node.getEnd()` in its
source file; the source file is reachable from the record's node
(`getSourceFile()`), or from `collectSources(realRoot, context)` keyed
by `relPath` if the native node view does not expose it — implementation
choice, tested either way.

## R7: Diagnostics when no artifact exists

Today an absent `coverage-final.json` produces readBounded's
`skipping coverage/coverage-final.json: unreadable` line. With two
candidate paths, the probe uses `lstat` directly so the Istanbul
absence is silent when lcov exists. **Decision**: when neither exists,
write one line: `reading-stone: no coverage artifact
(coverage/coverage-final.json or coverage/lcov.info)`.
