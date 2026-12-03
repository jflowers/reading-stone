# Contract: `coverage` method (JSON-RPC) — amended for lcov input

**Feature Branch**: `006-lcov-coverage-input`
**Amends**: [specs/002-analysis-engine/contracts/coverage.md](../../002-analysis-engine/contracts/coverage.md)
**Protocol pin**: Gaze analyzer protocol v1.2.0
**Capability**: none — `coverage` is a core method (unchanged)

Request, success envelope, field list, ordering, determinism, and the
error table are **unchanged** from spec 002's contract. This document
restates the sections that change: the artifact rules, the field
sources, and attribution. Sections of spec 002's contract not named
here (null end columns, Istanbul resource bounds, Istanbul per-entry
tolerance) remain in force for the Istanbul path.

## Request (unchanged)

```json
{"jsonrpc": "2.0", "id": 3, "method": "coverage",
 "params": {"root_path": "/abs/path/to/project", "patterns": ["src/..."]}}
```

## Success response (shape unchanged)

```json
{"jsonrpc": "2.0", "id": 3, "result": {
  "functions": [
    {"covered_stmts": 2, "end_line": 6, "file": "src/outer.ts",
     "function": "outer", "percentage": 100, "start_line": 1,
     "total_stmts": 2}
  ]
}}
```

| Field | From Istanbul | From lcov |
|-------|---------------|-----------|
| `file` | document key, root-relative POSIX | `SF` path, root-relative POSIX |
| `function` | fnMap name verbatim | extraction record name (= `complexity`'s `name`) |
| `start_line` | fnMap `decl.start.line` | extraction record line (= `complexity`'s `line`) |
| `end_line` | fnMap `loc.end.line` | line of the record node's end |
| `covered_stmts` | attributed statements with count > 0 | owned `DA` lines with count > 0 |
| `total_stmts` | attributed statements | owned `DA` lines |
| `percentage` | `(covered * 100) / total`; `0` when total is 0 | same |

Entries are ordered by `(file, start_line, function)`; repeated requests
on the same tree and artifact are byte-identical.

## Artifact rules

**Selection** (one artifact per request):

1. A directory entry at `<root>/coverage/coverage-final.json` →
   Istanbul, read and degraded exactly per spec 002's contract. No
   fallback to lcov, even when the Istanbul document is unusable.
2. Otherwise a directory entry at `<root>/coverage/lcov.info` → lcov.
3. Otherwise → `{"functions": []}` and one stderr line:
   `reading-stone: no coverage artifact (coverage/coverage-final.json or coverage/lcov.info)`.

Neither location is configurable in v1.

**Consumption, never production** (the constitution's required
conflict-resolution record, amending spec 002 FR-025): reading-stone
never runs the analyzed project's tests and never collects coverage
itself. It reads the pre-existing artifact — Istanbul JSON or lcov —
that the project's own test run produced (vitest, jest, c8, Bun,
node:test). On the lcov path it also parses the analyzed sources with
the TypeScript compiler, exactly as `complexity` does, to find function
boundaries; analyzed code is never executed (Constitution Principle V).

**lcov records**: only `SF:`, `DA:`, and `end_of_record` carry meaning.
`FN`, `FNDA`, `FNF`, `FNH`, `BRDA`, `BRF`, `BRH`, `LF`, `LH`, `TN`,
`VER`, blank lines, and unknown lines are ignored. CRLF is accepted.
`DA:<line>,<count>[,<checksum>]` with a positive integer line and a
non-negative integer count (safe integers) conforms.

**lcov degradation** (none is a JSON-RPC error):

| Condition | Result | stderr |
|-----------|--------|--------|
| bounded-reader skip (unreadable, symlink, not a regular file, > 16 MiB, invalid UTF-8) | `{"functions": []}` | the reader's one line |
| empty document, or no lines inside records | `{"functions": []}` | none |
| records present, none conforming | `{"functions": []}` | `reading-stone: skipping coverage/lcov.info: no conforming records` |
| one non-conforming record (malformed `DA`, empty `SF`, `SF` before the previous `end_of_record`) | that record skipped | none |
| final record without `end_of_record` | that record dropped, the rest report | `reading-stone: skipping coverage/lcov.info: unterminated final record` |
| a file over 50,000 distinct `DA` lines or 5,000 records | that file skipped | `reading-stone: skipping <file>: coverage record budget exceeded` |
| a file exceeding the remaining attribution work budget (25,000,000 shared) | that file skipped | `reading-stone: skipping <file>: attribution work budget exceeded` |

**Paths**: `SF` paths may be root-relative or absolute; each resolves
against both the realpath root and the request's cwd-resolved
`root_path` spelling (as Istanbul keys do). A path under neither is
skipped silently. Records resolving to the same file merge: a line is
covered when any of its counts is > 0, and counts once in the total.

**Which files report**: an lcov file reports only when it is in the
source arm `complexity` analyzes for the same `root_path` and
`patterns`; each of its extraction records yields one entry (with
`total_stmts` 0 and `percentage` 0 when no `DA` line is owned). Files
absent from the artifact produce no entries in either format; Gaze
scores functions without an entry at 0%.

## Attribution rules

**Istanbul** (unchanged, spec 002 FR-023): each statement is attributed
to the innermost fnMap function whose `loc` contains the statement's
start.

**lcov — line ownership**: a `DA` line `L` is owned by every extraction
record `R` of the file whose line range contains `L`, except a record
`R` that contains a nested record `N` (source range strictly within
`R`'s) with `N.start_line < L < N.end_line`. Normative fixtures (spec
US2):

| Source (lines) | `DA` | Result |
|---|---|---|
| `function a` 1–3 | 1:1, 2:1, 3:0 | `a` 2/3 → `66.66666666666667` |
| `outer` 1–6; `const inner = () => {` 2 … `};` 4; `return inner();` 5 | 2:1, 3:0, 5:1 | `outer` 2/2 → 100; `inner` 1/2 → 50 |
| `export function outer() { const inner = () => 1; return inner(); }` (1) | 1:1 | `outer` 1/1; `inner` 1/1 |
| `f` 1–3 with `return xs.map((x) => x * 2);` on 2 | 2:1 | `f` 1/1; no callback entry |
| `export const ops = { inc: (n) => n + 1, dec: (n) => n - 1 };` (1) | 1:0 | `inc` 0/1; `dec` 0/1 |

## Error responses (unchanged)

Identical to the `analyze` error table. All artifact-level conditions
degrade to empty or partial results, never errors.
