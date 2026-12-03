# Data Model: lcov Coverage Input

**Feature**: [spec.md](spec.md) · All entities are internal except
CoverageEntry, whose wire shape is unchanged.

## CoverageArtifact (selection)

| Value | Selected when |
|---|---|
| `istanbul` | `lstat(<root>/coverage/coverage-final.json)` does not fail with `ENOENT` |
| `lcov` | not `istanbul`, and `lstat(<root>/coverage/lcov.info)` does not fail with `ENOENT` |
| `none` | neither — `[]` plus one diagnostic line |

Selection never reads the file; the chosen path is then read through
`readBounded`, whose own skips apply.

## LcovRecord (parsed)

One `SF` … `end_of_record` block.

| Field | Type | Rule |
|---|---|---|
| `sourcePath` | string | text after `SF:`; non-empty, untrimmed except a trailing `\r` |
| `lines` | `Map<number, boolean>` | `DA` line → covered (count > 0); repeated lines OR together |

**Line grammar** (after stripping one trailing `\r`):

- `SF:<path>` — opens a record. Inside an open record: the open record
  is non-conforming (skipped) and a new one opens.
- `DA:<line>,<count>` or `DA:<line>,<count>,<checksum>` — `<line>`
  matches `^[1-9][0-9]*$`, `<count>` matches `^[0-9]+$`, both
  `Number.isSafeInteger` after conversion. Anything else marks the open
  record non-conforming. A `DA` outside a record is ignored.
- `end_of_record` — closes the open record (conforming unless marked).
  Outside a record: ignored.
- Anything else (blank, `TN:`, `VER:`, `FN*`, `BR*`, `LF`, `LH`):
  ignored.
- EOF with a record open → dropped; `unterminated final record`
  diagnostic.

**Counters** (for the zero-conformance diagnostic): `recordCount`
(records opened), `conformingCount`.

## LineCoverage (merged per file)

`Map<relPath, Map<line, boolean>>`. Each conforming record's
`sourcePath` resolves through `containedRelativePath(realRoot,
logicalRoot, sourcePath)` (existing helper); unresolvable paths are
dropped. Records resolving to one `relPath` merge by OR per line.

## Ownership (per file)

Inputs: the file's extraction records, each with `line`, `endLine`
(line of `node.getEnd()`), and `[startOffset, endOffset)` =
`node.getStart()`..`node.getEnd()`.

`owners(L) = { R : R.line ≤ L ≤ R.endLine } \ { R : ∃ N ≠ R,
R.start ≤ N.start ∧ N.end ≤ R.end ∧ (N.start, N.end) ≠ (R.start, R.end)
∧ N.line < L < N.endLine }`

Per record: `total = |{L ∈ lines : R ∈ owners(L)}|`, `covered` = the
same over lines whose value is `true`.

Work per file = `|lines| × |records|`, charged against the shared
`MAX_ATTRIBUTION_WORK` budget; per-file caps
`MAX_STATEMENTS_PER_FILE_ENTRY` (distinct lines) and
`MAX_FUNCTIONS_PER_FILE_ENTRY` (records) apply first.

## CoverageEntry (wire, unchanged)

| Field | Istanbul source | lcov source |
|---|---|---|
| `file` | document key, root-relative | record `relPath` |
| `function` | `fnMap[k].name` | record `name` |
| `start_line` | `fnMap[k].decl.start.line` | record `line` |
| `end_line` | `fnMap[k].loc.end.line` | record `endLine` |
| `covered_stmts` | statements with `s > 0` | owned lines covered |
| `total_stmts` | attributed statements | owned lines |
| `percentage` | `(covered * 100) / total`, `0` when total is 0 | same |

Entries are emitted for every extraction record of every file present
in LineCoverage, sorted by `(file, start_line, function)`.
