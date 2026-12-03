// Coverage attribution and degradation fixtures for src/coverage.ts (T026;
// spec US4 scenarios 1-7; FR-023 through FR-026; SC-004; research R10;
// Assumption 14; Constitution Principles I, II, and V).
//
// RED-FIRST: src/coverage.ts does not exist yet — T028 creates it — so this
// suite fails on module resolution by design (tasks.md: US4 tests are
// written first and observed to FAIL before the paired implementation
// lands).
//
// ENTRY CONTRACT — the reading of the feature artifacts, recorded per the
// task brief and the complexity-suite precedent:
//
// - The import is `parseCoverage` from ../src/coverage.js. contracts/
//   coverage.md pins the external surface as the `coverage` method's
//   {"functions": [...]} payload, and research R10 names the module
//   src/coverage.ts reading <root>/coverage/coverage-final.json through the
//   bounded safe reader. The analyze/complexity precedent is task-for-task:
//   analyze(rootPath, patterns, stderr) and computeComplexity(rootPath,
//   patterns, stderr) return the serialized wire arrays while the server
//   handler wraps them as {"functions": [...]}. The pinned surface is
//   therefore parseCoverage(rootPath, patterns, stderr) returning the
//   serialized CoverageEntry[] (data-model.md), with absent/null patterns
//   meaning the whole tree (FR-001's catch-all).
// - Like tests/complexity.test.ts's complexityTree, coverageTree below
//   accepts BOTH documented result shapes — the bare serialized entry array
//   and the {"functions": [...]} payload — and fails loud on anything
//   else. The JSON-RPC envelope, parameter validation, and dispatch wiring
//   are pinned end-to-end by tests/server.test.ts.
//
// PERCENTAGE PRECISION (reconciled): every spec artifact that states a
// concrete value — issue #3, quickstart.md, tasks T026/T035, and the
// server-suite golden (tests/server.test.ts) — pins the literal double
// 66.66666666666667 for a 2-of-3 attribution. That double is produced by
// the multiply-first association (2 * 100) / 3; the division-first
// expression (2 / 3) * 100 is one ulp lower (66.66666666666666). The
// tables below pin the literal, so src/coverage.ts MUST associate as
// (covered * 100) / total. total_stmts 0 yields
// exactly 0.0 — never a division error (FR-023).
//
// ATTRIBUTION RULE (FR-023; contracts/coverage.md; research R10): each
// statementMap statement is attributed to the innermost fnMap function whose
// loc range contains the statement's start, compared as (line, column);
// innermost = smallest span; ties broken by fnMap key lexicographic order
// (smallest key wins). start_line is fnMap decl.start.line, end_line is
// fnMap loc.end.line, and function is the fnMap name verbatim, including
// (anonymous_N) forms.
//
// FIXTURE STYLE (Assumption 14): every coverage document is a hand-authored
// Istanbul JSON document — no test execution ever runs (Constitution
// Principle V: the pre-existing artifact is consumed, never produced;
// FR-025) — written into a temp fixture tree at
// <root>/coverage/coverage-final.json. Jest-shaped documents key files by
// absolute path (joined from the realpath-resolved root, the extract-suite
// precedent, so macOS's /var symlink can never break containment);
// vitest-shaped documents key by root-relative path. Both normalize to
// root-relative POSIX file values. The planted .ts sources mirror the
// documents' line numbers — each line's 1-based array index IS its line
// number, so the expected tables are auditable in place — though the
// coverage surface never reads them. src/ghost.ts is deliberately NOT
// planted: FR-024 pins root containment and patterns only (research R10
// rejects conforming entries to discovered sources), so a document entry
// with no on-disk file must still report.
//
// REVIEW-FIX PINS (the code-review cycles this suite grew): the vitest v8
// emitter-shape tree pins the null-end-column conformance relaxation (the
// guard-critical false negative: real v8 artifacts write "column": null on
// END positions, and the old numeric-column requirement silently emptied
// them); the zero-conformance diagnostic pins the one stderr line a
// parseable-but-nowhere-conforming document now writes; and the
// resource-bound fixtures pin the per-entry record caps and the
// document-level attribution work budget (sizes generated from the
// src/coverage.ts constants — MAX_FUNCTIONS_PER_FILE_ENTRY = 5000,
// MAX_STATEMENTS_PER_FILE_ENTRY = 50000, MAX_ATTRIBUTION_WORK = 25,000,000
// — each crossed by exactly one record or work unit).

import { realpathSync } from "node:fs";
import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  truncate,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { computeComplexity } from "../src/complexity.js";
import { parseCoverage } from "../src/coverage.js";
import {
  createFixtureTree,
  drainCleanups,
  memorySink,
  registerCleanup,
} from "./helpers/fixtures.js";

/** One serialized coverage entry (the seven FR-024 wire fields). */
interface WireEntry {
  readonly file: string;
  readonly function: string;
  readonly start_line: number;
  readonly end_line: number;
  readonly covered_stmts: number;
  readonly total_stmts: number;
  readonly percentage: number;
}

// Narrows the result through the two documented shapes (see the header's
// ENTRY CONTRACT note). A missing functions array is a malformed result, not
// a soft zero — fail loud rather than assert against [].
function isEntriesContainer(
  value: unknown,
): value is { functions: readonly WireEntry[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { functions?: unknown }).functions)
  );
}

function extractEntries(result: unknown): readonly WireEntry[] {
  if (Array.isArray(result)) {
    return result as readonly WireEntry[];
  }
  if (isEntriesContainer(result)) {
    return result.functions;
  }
  throw new Error(
    "unexpected coverage result shape: expected the serialized CoverageEntry[] payload or an object with a functions array",
  );
}

// Runs one coverage parse with a fresh stderr sink; absent patterns mean
// the whole tree (FR-001's catch-all), exactly as the complexity suite
// drives computeComplexity.
async function coverageTree(
  root: string,
  patterns?: string[] | null,
): Promise<{ entries: readonly WireEntry[]; stderr: () => string }> {
  const sink = memorySink();
  const result: unknown = await parseCoverage(root, patterns, sink.stream);
  return { entries: extractEntries(result), stderr: sink.text };
}

// Fixture trees register their cleanup with the shared helpers so every
// test body stays linear; afterEach drains the queue in creation order.
afterEach(drainCleanups);

async function makeTree(files: Readonly<Record<string, string>>): Promise<string> {
  const tree = await createFixtureTree(files);
  registerCleanup(tree.cleanup);
  // The production caller passes a root that discovery's resolveRoot already
  // realpath-resolved; the fixture's mkdtemp path sits behind macOS's /var
  // symlink, so resolve it the same way before joining absolute file keys.
  return realpathSync(tree.root);
}

// chmod-based inaccessibility is meaningless for root, where mode bits do
// not restrict the owner.
const runningAsRoot = typeof process.getuid === "function" && process.getuid() === 0;

// Plants one coverage document at the conventional artifact location
// (FR-023: <root>/coverage/coverage-final.json — the only location read;
// the tree is never walked for coverage).
async function plantCoverageDocument(root: string, document: string): Promise<void> {
  const target = join(root, "coverage", "coverage-final.json");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, document, "utf8");
}

// Finds the unique entry for (name, file) — the one-entry-per-fixture
// invariant every focused assertion relies on; a miss or a duplicate is an
// extraction or fixture bug, never a soft match.
function entryFor(
  entries: readonly WireEntry[],
  name: string,
  file: string,
): WireEntry {
  let found: WireEntry | undefined;
  let count = 0;
  for (const entry of entries) {
    if (entry.function === name && entry.file === file) {
      found = entry;
      count += 1;
    }
  }
  if (count !== 1 || found === undefined) {
    throw new Error(
      `expected exactly one coverage entry named "${name}" in ${file}, found ${count}`,
    );
  }
  return found;
}

// The identity tuple every ordering assertion projects onto: FR-024's
// (file, start_line, function).
function entryTuples(entries: readonly WireEntry[]): Array<[string, number, string]> {
  return entries.map((entry) => [entry.file, entry.start_line, entry.function]);
}

// The full contract projection: every field of the wire entry.
function entryProjection(
  entries: readonly WireEntry[],
): ReadonlyArray<Record<string, unknown>> {
  return entries.map((entry) => ({
    file: entry.file,
    function: entry.function,
    start_line: entry.start_line,
    end_line: entry.end_line,
    covered_stmts: entry.covered_stmts,
    total_stmts: entry.total_stmts,
    percentage: entry.percentage,
  }));
}

// The FR-024 total order over identity tuples: (file, start_line,
// function), codepoint comparison for the string keys.
function compareTuples(
  a: readonly [string, number, string],
  b: readonly [string, number, string],
): number {
  if (a[0] !== b[0]) {
    return a[0] < b[0] ? -1 : 1;
  }
  if (a[1] !== b[1]) {
    return a[1] - b[1];
  }
  if (a[2] !== b[2]) {
    return a[2] < b[2] ? -1 : 1;
  }
  return 0;
}

// The closed entry key set — FR-024's "exactly" seven fields; anything
// beyond these keys is a wire-shape violation.
const ENTRY_KEYS: readonly string[] = [
  "covered_stmts",
  "end_line",
  "file",
  "function",
  "percentage",
  "start_line",
  "total_stmts",
];

// FR-024 invariants over a whole result: exact seven-field key sets, the
// documented (file, start_line, function) total order, integer line and
// count fields, covered never exceeding total, and a numeric percentage.
function expectWireInvariants(entries: readonly WireEntry[]): void {
  const tuples = entryTuples(entries);
  expect(tuples).toEqual([...tuples].sort(compareTuples));
  for (const entry of entries) {
    expect(Object.keys(entry).sort()).toEqual([...ENTRY_KEYS]);
    expect(Number.isInteger(entry.start_line)).toBe(true);
    expect(entry.start_line).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(entry.end_line)).toBe(true);
    expect(entry.end_line).toBeGreaterThanOrEqual(entry.start_line);
    expect(Number.isInteger(entry.covered_stmts)).toBe(true);
    expect(entry.covered_stmts).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(entry.total_stmts)).toBe(true);
    expect(entry.total_stmts).toBeGreaterThanOrEqual(0);
    expect(entry.covered_stmts).toBeLessThanOrEqual(entry.total_stmts);
    expect(entry.percentage).toBeTypeOf("number");
  }
}

// ---------------------------------------------------------------------------
// Istanbul fixture vocabulary (research R10's document model): 1-based
// lines, 0-based columns. The helpers keep every hand-authored document
// below positional and auditable.
// ---------------------------------------------------------------------------

/** One Istanbul position (1-based line, 0-based column). */
interface Position {
  readonly line: number;
  readonly column: number;
}

/** One Istanbul location range. */
interface Loc {
  readonly start: Position;
  readonly end: Position;
}

/** One Istanbul fnMap record. */
interface FnRecord {
  readonly name: string;
  readonly decl: Loc;
  readonly loc: Loc;
}

function pos(line: number, column: number): Position {
  return { line, column };
}

function loc(
  startLine: number,
  startColumn: number,
  endLine: number,
  endColumn: number,
): Loc {
  return { start: pos(startLine, startColumn), end: pos(endLine, endColumn) };
}

function fnRecord(name: string, decl: Loc, body: Loc): FnRecord {
  return { name, decl, loc: body };
}

// ---------------------------------------------------------------------------
// The attribution project (FR-023/FR-024; US4 scenarios 1-2, 7): five files
// whose planted sources mirror the documents' positions. math.ts pins
// full and partial coverage; noop.ts pins the zero-statement function;
// nested.ts pins innermost attribution; callbacks.ts pins the verbatim
// (anonymous_0) name; ghost.ts (unplanted) pins document-derived entries.
// ---------------------------------------------------------------------------

const MATH_SOURCE = [
  "export function add(a: number, b: number): number {",
  "  return a + b;",
  "}",
  "",
  "export function divide(a: number, b: number): number {",
  "  if (b === 0) {",
  "    return 0;",
  "  }",
  "  return a / b;",
  "}",
  "",
].join("\n");

const NOOP_SOURCE = ["export function noop(): void {}", ""].join("\n");

const NESTED_SOURCE = [
  "export function outer(value: number): number {",
  "  function inner(input: number): number {",
  "    return input * 2;",
  "  }",
  "  if (value > 0) {",
  "    return inner(value);",
  "  }",
  "  return 0;",
  "}",
  "",
].join("\n");

const CALLBACKS_SOURCE = [
  "export function applyEach(values: number[]): number[] {",
  "  return values.map(function (value: number): number {",
  "    return value * 2;",
  "  });",
  "}",
  "",
].join("\n");

// add runs fully (1/1); divide's then-branch never runs (2 of 3 covered).
const MATH_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 15), // return a + b;
    "1": loc(6, 2, 8, 3), // if (b === 0) { ... }
    "2": loc(7, 4, 7, 13), // return 0; (never taken)
    "3": loc(9, 2, 9, 14), // return a / b;
  },
  fnMap: {
    "0": fnRecord("add", loc(1, 16, 1, 19), loc(1, 7, 3, 2)),
    "1": fnRecord("divide", loc(5, 16, 5, 22), loc(5, 7, 10, 2)),
  },
  s: { "0": 1, "1": 1, "2": 0, "3": 1 },
  // Documented-ignored Istanbul noise (data-model.md: branchMap/b/f may be
  // present and are ignored). The values contradict s on purpose — an
  // implementation consulting f would report add as uncovered and flip the
  // expected tables below.
  branchMap: {
    "0": {
      loc: loc(6, 2, 6, 15),
      type: "if",
      locations: [loc(6, 2, 6, 15), loc(7, 4, 7, 13)],
    },
  },
  b: { "0": [0, 0] },
  f: { "0": 0, "1": 0 },
};

// An empty body: no statements to attribute, so total_stmts is 0 and
// percentage is exactly 0.0 — never a division error (FR-023).
const NOOP_COVERAGE = {
  statementMap: {},
  fnMap: {
    "0": fnRecord("noop", loc(1, 16, 1, 20), loc(1, 7, 1, 31)),
  },
  s: {},
};

// One call outer(-1): the if evaluates, the positive branch and inner never
// run, return 0 does. inner's body statement attributes to inner alone
// (US4 scenario 7); outer totals exactly its three own statements.
const NESTED_COVERAGE = {
  statementMap: {
    "0": loc(3, 4, 3, 19), // return input * 2; (inner only)
    "1": loc(5, 2, 7, 3), // if (value > 0) { ... }
    "2": loc(6, 4, 6, 21), // return inner(value); (never taken)
    "3": loc(8, 2, 8, 10), // return 0;
  },
  fnMap: {
    "0": fnRecord("outer", loc(1, 16, 1, 21), loc(1, 7, 9, 2)),
    "1": fnRecord("inner", loc(2, 11, 2, 16), loc(2, 4, 4, 5)),
  },
  s: { "0": 0, "1": 1, "2": 0, "3": 1 },
};

// applyEach called once over four values: the map statement (start column 2,
// before the anonymous loc begins at column 20) attributes to applyEach;
// the callback body statement attributes to the innermost (anonymous_0).
const CALLBACKS_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 4, 6), // return values.map(...);
    "1": loc(3, 6, 3, 21), // return value * 2; (runs four times)
  },
  fnMap: {
    "0": fnRecord("applyEach", loc(1, 16, 1, 25), loc(1, 7, 5, 2)),
    "1": fnRecord("(anonymous_0)", loc(2, 20, 2, 28), loc(2, 20, 4, 5)),
  },
  s: { "0": 1, "1": 4 },
};

// No on-disk counterpart is planted for this entry (see the header): the
// document alone must report it. One of two statements covered.
const PHANTOM_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 26), // const doubled = step * 2;
    "1": loc(3, 2, 3, 16), // return doubled; (never taken)
  },
  fnMap: {
    "0": fnRecord("phantom", loc(1, 16, 1, 23), loc(1, 7, 4, 2)),
  },
  s: { "0": 1, "1": 0 },
};

const PROJECT_SOURCES: Readonly<Record<string, string>> = {
  "src/callbacks.ts": CALLBACKS_SOURCE,
  "src/nested.ts": NESTED_SOURCE,
  "src/utils/math.ts": MATH_SOURCE,
  "src/utils/noop.ts": NOOP_SOURCE,
  // src/ghost.ts is deliberately absent — see the header's fixture note.
};

const PROJECT_FILES: Readonly<Record<string, Record<string, unknown>>> = {
  "src/callbacks.ts": CALLBACKS_COVERAGE,
  "src/ghost.ts": PHANTOM_COVERAGE,
  "src/nested.ts": NESTED_COVERAGE,
  "src/utils/math.ts": MATH_COVERAGE,
  "src/utils/noop.ts": NOOP_COVERAGE,
};

// One project document in either emitter shape: vitest-shaped keys the
// files root-relatively; jest-shaped keys them absolutely (joined from the
// resolved root). Both must normalize to the same root-relative POSIX
// file values (US4 scenarios 1-2).
function projectDocument(root: string, absoluteKeys: boolean): string {
  const doc: Record<string, unknown> = {};
  for (const [relativePath, fileCoverage] of Object.entries(PROJECT_FILES)) {
    doc[absoluteKeys ? join(root, relativePath) : relativePath] = fileCoverage;
  }
  return JSON.stringify(doc);
}

async function vitestShapedProjectTree(): Promise<string> {
  const root = await makeTree(PROJECT_SOURCES);
  await plantCoverageDocument(root, projectDocument(root, false));
  return root;
}

async function jestShapedProjectTree(): Promise<string> {
  const root = await makeTree(PROJECT_SOURCES);
  await plantCoverageDocument(root, projectDocument(root, true));
  return root;
}

// The exact entries over the attribution project, ordered by
// (file, start_line, function): callbacks < ghost < nested < utils/math <
// utils/noop; same-file ties by start_line. Percentages carry the pinned
// formula's expression (see the header's PERCENTAGE PRECISION note).
const PROJECT_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/callbacks.ts",
    function: "applyEach",
    start_line: 1,
    end_line: 5,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/callbacks.ts",
    function: "(anonymous_0)",
    start_line: 2,
    end_line: 4,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/ghost.ts",
    function: "phantom",
    start_line: 1,
    end_line: 4,
    covered_stmts: 1,
    total_stmts: 2,
    percentage: 50,
  },
  {
    file: "src/nested.ts",
    function: "outer",
    start_line: 1,
    end_line: 9,
    covered_stmts: 2,
    total_stmts: 3,
    percentage: 66.66666666666667,
  },
  {
    file: "src/nested.ts",
    function: "inner",
    start_line: 2,
    end_line: 4,
    covered_stmts: 0,
    total_stmts: 1,
    percentage: 0,
  },
  {
    file: "src/utils/math.ts",
    function: "add",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/utils/math.ts",
    function: "divide",
    start_line: 5,
    end_line: 10,
    covered_stmts: 2,
    total_stmts: 3,
    percentage: 66.66666666666667,
  },
  {
    file: "src/utils/noop.ts",
    function: "noop",
    start_line: 1,
    end_line: 1,
    covered_stmts: 0,
    total_stmts: 0,
    percentage: 0,
  },
];

// ---------------------------------------------------------------------------
// The pattern-scoping tree (FR-001/FR-024; US4 scenario 6): nested.ts and
// math.ts reuse the attribution bodies; utils-extra/edge.ts sits behind the
// "/-boundary that separates the src/utils prefix from src/utils-extra.
// No sources are planted — the coverage surface never walks the tree.
// ---------------------------------------------------------------------------

const EDGE_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14), // return flag;
  },
  fnMap: {
    "0": fnRecord("edge", loc(1, 16, 1, 20), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

function patternsDocument(): string {
  return JSON.stringify({
    "src/nested.ts": NESTED_COVERAGE,
    "src/utils-extra/edge.ts": EDGE_COVERAGE,
    "src/utils/math.ts": MATH_COVERAGE,
  });
}

async function patternsTree(): Promise<string> {
  const root = await makeTree({});
  await plantCoverageDocument(root, patternsDocument());
  return root;
}

// The whole-tree table: nested < utils-extra/edge < utils/math ("-" sorts
// before "/" at the eighth character), so the boundary file also pins
// result ordering across a directory edge.
const PATTERNS_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/nested.ts",
    function: "outer",
    start_line: 1,
    end_line: 9,
    covered_stmts: 2,
    total_stmts: 3,
    percentage: 66.66666666666667,
  },
  {
    file: "src/nested.ts",
    function: "inner",
    start_line: 2,
    end_line: 4,
    covered_stmts: 0,
    total_stmts: 1,
    percentage: 0,
  },
  {
    file: "src/utils-extra/edge.ts",
    function: "edge",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/utils/math.ts",
    function: "add",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/utils/math.ts",
    function: "divide",
    start_line: 5,
    end_line: 10,
    covered_stmts: 2,
    total_stmts: 3,
    percentage: 66.66666666666667,
  },
];

// ["src/utils"] keeps exactly the math entries (add, divide).
const PATTERNS_UTILS_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  PROJECT_EXPECTED[5],
  PROJECT_EXPECTED[6],
];

// ["src/nested.ts"] — an exact-file pattern — keeps exactly outer, inner.
const PATTERNS_NESTED_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  PROJECT_EXPECTED[3],
  PROJECT_EXPECTED[4],
];

// ---------------------------------------------------------------------------
// The per-entry-tolerance tree (FR-026; US4 scenario 5): two conforming
// entries plus one non-conforming entry per failure kind — statementMap
// missing, fnMap not an object, s missing, an fnMap record missing its loc
// (the referenced shape does not hold), and a file entry that is not an
// object at all.
// ---------------------------------------------------------------------------

const STEADY_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14), // return flag;
  },
  fnMap: {
    "0": fnRecord("steady", loc(1, 16, 1, 22), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

const BRIGHT_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 26), // const doubled = step * 2;
    "1": loc(3, 2, 3, 16), // return doubled; (never taken)
  },
  fnMap: {
    "0": fnRecord("bright", loc(1, 16, 1, 22), loc(1, 7, 4, 2)),
  },
  s: { "0": 1, "1": 0 },
};

// statementMap absent entirely.
const MISSING_STATEMENT_MAP = {
  fnMap: {
    "0": fnRecord("omitted", loc(1, 16, 1, 23), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

// fnMap present but not an object.
const SCALAR_FN_MAP = {
  statementMap: { "0": loc(2, 2, 2, 14) },
  fnMap: "not-a-map",
  s: { "0": 1 },
};

// s absent entirely.
const MISSING_S = {
  statementMap: { "0": loc(2, 2, 2, 14) },
  fnMap: {
    "0": fnRecord("countless", loc(1, 16, 1, 25), loc(1, 7, 3, 2)),
  },
};

// fnMap's referenced shape does not hold: loc is missing from the record.
const SHAPELESS_FN = {
  statementMap: { "0": loc(2, 2, 2, 14) },
  fnMap: {
    "0": { name: "shapeless", decl: loc(1, 16, 1, 26) },
  },
  s: { "0": 1 },
};

function toleranceDocument(): string {
  return JSON.stringify({
    "src/alpha.ts": STEADY_COVERAGE,
    "src/zulu.ts": BRIGHT_COVERAGE,
    "src/missing-statement-map.ts": MISSING_STATEMENT_MAP,
    "src/scalar-fn-map.ts": SCALAR_FN_MAP,
    "src/missing-s.ts": MISSING_S,
    "src/shapeless-fn.ts": SHAPELESS_FN,
    // A file entry that is not an object at all.
    "src/scalar-entry.ts": 3,
  });
}

const TOLERANCE_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/alpha.ts",
    function: "steady",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/zulu.ts",
    function: "bright",
    start_line: 1,
    end_line: 4,
    covered_stmts: 1,
    total_stmts: 2,
    percentage: 50,
  },
];

// ---------------------------------------------------------------------------
// The attribution-rule edge cases: an equal-span tie decided by fnMap key
// lexicographic order ("10" < "2" — discriminated from insertion order,
// which enumerates "2" first), an overlapping pair where the smallest span
// starts EARLIER than the larger (discriminated from latest-start), and a
// record whose decl.start.line differs from its loc.start.line (pinning
// start_line's source). Identical loc ranges cannot arise from real code,
// but the pinned rule is total: Assumption 14's hand-authored documents
// probe exactly what FR-023 says.
// ---------------------------------------------------------------------------

const TIE_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14),
  },
  fnMap: {
    // Insertion order enumerates "2" before "10", but the tiebreak is
    // lexicographic: "10" < "2", so the statement attributes to tieTen.
    "2": fnRecord("tieTwo", loc(1, 16, 1, 22), loc(1, 7, 3, 2)),
    "10": fnRecord("tieTen", loc(1, 16, 1, 22), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

const OVERLAP_COVERAGE = {
  statementMap: {
    // Contained in BOTH ranges: earlyNarrow (lines 2-4) has the smaller
    // span even though lateBroad (lines 3-20) starts later — smallest span
    // wins, not latest start.
    "0": loc(3, 5, 3, 19),
    // Contained in lateBroad only.
    "1": loc(15, 2, 15, 16),
  },
  fnMap: {
    "0": fnRecord("earlyNarrow", loc(2, 4, 2, 15), loc(2, 0, 4, 10)),
    "1": fnRecord("lateBroad", loc(3, 4, 3, 14), loc(3, 0, 20, 1)),
  },
  s: { "0": 1, "1": 0 },
};

const DECL_LINE_COVERAGE = {
  statementMap: {
    "0": loc(5, 2, 5, 14),
  },
  fnMap: {
    // decl.start.line (4) deliberately differs from loc.start.line (2):
    // start_line must come from the declaration, end_line from loc.end.
    "0": fnRecord("declaredLate", loc(4, 9, 4, 21), loc(2, 2, 6, 3)),
  },
  s: { "0": 1 },
};

function edgeCasesDocument(): string {
  return JSON.stringify({
    "src/decl-line.ts": DECL_LINE_COVERAGE,
    "src/overlap.ts": OVERLAP_COVERAGE,
    "src/tie.ts": TIE_COVERAGE,
  });
}

async function edgeCasesTree(): Promise<string> {
  const root = await makeTree({});
  await plantCoverageDocument(root, edgeCasesDocument());
  return root;
}

const EDGE_CASES_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/decl-line.ts",
    function: "declaredLate",
    start_line: 4,
    end_line: 6,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/overlap.ts",
    function: "earlyNarrow",
    start_line: 2,
    end_line: 4,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/overlap.ts",
    function: "lateBroad",
    start_line: 3,
    end_line: 20,
    covered_stmts: 0,
    total_stmts: 1,
    percentage: 0,
  },
  {
    file: "src/tie.ts",
    function: "tieTen",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
  {
    file: "src/tie.ts",
    function: "tieTwo",
    start_line: 1,
    end_line: 3,
    covered_stmts: 0,
    total_stmts: 0,
    percentage: 0,
  },
];

// ---------------------------------------------------------------------------
// The containment tree (FR-024; spec edge case): one absolute key under the
// resolved root plus three escapes — an absolute sibling that shares the
// root's leading string (a startsWith check would wrongly keep it), an
// absolute path elsewhere entirely, and a relative key that resolves above
// the root.
// ---------------------------------------------------------------------------

const INSIDE_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14),
  },
  fnMap: {
    "0": fnRecord("inside", loc(1, 16, 1, 22), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

const TRAP_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14),
  },
  fnMap: {
    "0": fnRecord("prefixTrap", loc(1, 16, 1, 26), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

const STRANGER_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14),
  },
  fnMap: {
    "0": fnRecord("stranger", loc(1, 16, 1, 24), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

const ESCAPE_COVERAGE = {
  statementMap: {
    "0": loc(2, 2, 2, 14),
  },
  fnMap: {
    "0": fnRecord("escape", loc(1, 16, 1, 22), loc(1, 7, 3, 2)),
  },
  s: { "0": 1 },
};

function containmentDocument(root: string): string {
  return JSON.stringify({
    [join(root, "src/inside.ts")]: INSIDE_COVERAGE,
    // Shares the root's leading string but sits beside it, not under it —
    // lexical containment (path.relative) skips it; startsWith would not.
    [`${root}-trap/src/prefix.ts`]: TRAP_COVERAGE,
    "/definitely/elsewhere/src/stranger.ts": STRANGER_COVERAGE,
    // A relative key resolving above the root is an escape, not a file.
    "../escape.ts": ESCAPE_COVERAGE,
  });
}

const CONTAINMENT_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/inside.ts",
    function: "inside",
    start_line: 1,
    end_line: 3,
    covered_stmts: 1,
    total_stmts: 1,
    percentage: 100,
  },
];

// ---------------------------------------------------------------------------
// The vitest v8 emitter-shape tree (review fix: null end columns): the
// real vitest v8 pipeline writes `"column": null` on END positions when
// the sourcemap carries no column information — the motivating artifact
// had null end columns on 1542 of 1558 statementMap records and in 272
// fnMap decl/loc positions across its 250 records. Before the fix,
// requiring a numeric end column rejected every entry of such a document
// and parseCoverage answered {"functions": []} — the silent false negative
// (Constitution Principle II) this tree pins shut.
// ---------------------------------------------------------------------------

/** A null end column: the v8 emitter's "no column bound on this line". */
function v8End(line: number): { line: number; column: null } {
  return { line, column: null };
}

const V8_SOURCE = [
  "export function tally(values: number[]): number {",
  "  let total = 0;",
  "  for (const value of values) {",
  "    total += value;",
  "  }",
  "  return total;",
  "}",
  "",
].join("\n");

// Every END position is null-columned — statement ends, fnMap decl ends,
// and fnMap loc ends — mirroring the motivating artifact's dominant form.
// The v8 emitter also keys files absolutely; v8Document below does too.
const V8_NULL_END_COVERAGE = {
  statementMap: {
    "0": { start: pos(2, 2), end: v8End(2) }, // let total = 0;
    "1": { start: pos(3, 2), end: v8End(5) }, // for (const value of values) { ... }
    "2": { start: pos(4, 4), end: v8End(4) }, // total += value; (never taken)
    "3": { start: pos(6, 2), end: v8End(6) }, // return total;
  },
  fnMap: {
    "0": {
      name: "tally",
      decl: { start: pos(1, 16), end: v8End(1) },
      loc: { start: pos(1, 7), end: v8End(7) },
    },
  },
  s: { "0": 1, "1": 3, "2": 0, "3": 1 },
};

const V8_END_LINE_SOURCE = [
  "export function unboundedEnd(step: number): number {",
  "  const doubled = step * 2;",
  "  return doubled;",
  "}",
  "",
].join("\n");

// The normalized containment semantics: statement "1" sits ON the fnMap
// loc's end line at column 90 — beyond any plausible real column — and
// still attributes, because a null end column means the range holds
// through the whole end line.
const V8_END_LINE_COVERAGE = {
  statementMap: {
    "0": { start: pos(2, 2), end: v8End(2) },
    "1": { start: pos(3, 90), end: v8End(3) },
  },
  fnMap: {
    "0": {
      name: "unboundedEnd",
      decl: { start: pos(1, 16), end: v8End(1) },
      loc: { start: pos(1, 7), end: v8End(3) },
    },
  },
  s: { "0": 1, "1": 1 },
};

// The real vitest v8 emitter keys files by absolute path (the motivating
// artifact's shape).
function v8Document(root: string): string {
  return JSON.stringify({
    [join(root, "src/v8-end-line.ts")]: V8_END_LINE_COVERAGE,
    [join(root, "src/v8.ts")]: V8_NULL_END_COVERAGE,
  });
}

// "src/v8-end-line.ts" sorts before "src/v8.ts" ("-" before ".").
const V8_EXPECTED: ReadonlyArray<Record<string, unknown>> = [
  {
    file: "src/v8-end-line.ts",
    function: "unboundedEnd",
    start_line: 1,
    end_line: 3,
    covered_stmts: 2,
    total_stmts: 2,
    percentage: 100,
  },
  {
    file: "src/v8.ts",
    function: "tally",
    start_line: 1,
    end_line: 7,
    covered_stmts: 3,
    total_stmts: 4,
    percentage: 75,
  },
];

// ---------------------------------------------------------------------------
// The resource-bound fixtures (review fix: record caps and the attribution
// work budget). Generated sizes cross the src/coverage.ts constants by
// exactly one record or fit under the remainder by exactly one work unit;
// see the header's REVIEW-FIX PINS note for the constant values.
// ---------------------------------------------------------------------------

// 5001 fnMap records — one over the per-entry function cap.
function fnFloodCoverage(): Record<string, unknown> {
  const fnMap: Record<string, unknown> = {};
  for (let index = 0; index <= 5000; index += 1) {
    fnMap[String(index)] = fnRecord(`flood${index}`, loc(1, 0, 1, 0), loc(2, 0, 3, 0));
  }
  return { statementMap: { "0": loc(2, 2, 2, 10) }, fnMap, s: { "0": 1 } };
}

// 50001 statementMap records — one over the per-entry statement cap.
function statementFloodCoverage(): Record<string, unknown> {
  const statementMap: Record<string, unknown> = {};
  for (let index = 0; index <= 50000; index += 1) {
    statementMap[String(index)] = loc(2, 2, 2, 10);
  }
  return {
    statementMap,
    fnMap: { "0": fnRecord("drown", loc(1, 16, 1, 21), loc(1, 7, 3, 2)) },
    s: { "0": 1 },
  };
}

// statements × functions of attribution work in one conforming,
// under-the-caps file entry: every statement lies inside every fnMap loc,
// so the whole product is real containment work.
function workHeavyCoverage(
  statements: number,
  functions: number,
): Record<string, unknown> {
  const statementMap: Record<string, unknown> = {};
  for (let index = 0; index < statements; index += 1) {
    statementMap[String(index)] = loc(2, 2, 2, 10);
  }
  const fnMap: Record<string, unknown> = {};
  for (let index = 0; index < functions; index += 1) {
    fnMap[String(index)] = fnRecord(`work${index}`, loc(1, 0, 1, 0), loc(1, 0, 4, 0));
  }
  return { statementMap, fnMap, s: { "0": 1 } };
}

// ---------------------------------------------------------------------------
// The suites.
// ---------------------------------------------------------------------------

describe("emitter parity and attribution (FR-023/FR-024; US4 scenarios 1-2, 7)", () => {
  it("a vitest-shaped document (root-relative file keys) produces the exact expected entries (US4 scenario 1)", async () => {
    const root = await vitestShapedProjectTree();
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(PROJECT_EXPECTED);
    expectWireInvariants(run.entries);
    expect(run.stderr()).toBe("");
  });

  it("a jest-shaped document (absolute file keys) produces the identical expected entries (US4 scenario 2)", async () => {
    const root = await jestShapedProjectTree();
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(PROJECT_EXPECTED);
    expectWireInvariants(run.entries);
  });

  it("statements inside a nested function's range count toward the innermost enclosing function only (US4 scenario 7)", async () => {
    const root = await vitestShapedProjectTree();
    const run = await coverageTree(root);
    const inner = entryFor(run.entries, "inner", "src/nested.ts");
    const outer = entryFor(run.entries, "outer", "src/nested.ts");
    // inner's body statement (line 3) attributes to inner alone...
    expect(inner.total_stmts).toBe(1);
    // ...while outer totals exactly its three own statements (lines 5-8):
    // the nested statement never double-counts to the enclosing function.
    expect(outer.total_stmts).toBe(3);
  });

  it("fnMap names pass through verbatim, including the (anonymous_0) form (FR-024)", async () => {
    const root = await vitestShapedProjectTree();
    const run = await coverageTree(root);
    const anonymous = entryFor(run.entries, "(anonymous_0)", "src/callbacks.ts");
    expect(anonymous.covered_stmts).toBe(1);
    expect(anonymous.total_stmts).toBe(1);
  });

  it("percentage is (covered * 100) / total at full float precision, and exactly 0.0 when total_stmts is 0", async () => {
    const root = await vitestShapedProjectTree();
    const run = await coverageTree(root);
    // The pinned literal (issue #3, quickstart.md, tasks T026/T035, the
    // server golden): 66.66666666666667 is the double (2 * 100) / 3 —
    // the division-first (2 / 3) * 100 is one ulp lower.
    expect(entryFor(run.entries, "divide", "src/utils/math.ts").percentage).toBe(
      66.66666666666667,
    );
    // total_stmts 0 (noop) and covered 0 of a nonzero total (inner) both
    // yield exactly 0.0 — never a division error.
    expect(entryFor(run.entries, "noop", "src/utils/noop.ts").percentage).toBe(0);
    expect(entryFor(run.entries, "inner", "src/nested.ts").percentage).toBe(0);
  });

  it("a document entry with no on-disk source still reports (FR-024 pins containment and patterns only)", async () => {
    const root = await vitestShapedProjectTree();
    const run = await coverageTree(root);
    const phantom = entryFor(run.entries, "phantom", "src/ghost.ts");
    expect(phantom.covered_stmts).toBe(1);
    expect(phantom.total_stmts).toBe(2);
  });

  it("repeat responses over the same tree and artifact are byte-identical (SC-006)", async () => {
    const root = await vitestShapedProjectTree();
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(JSON.stringify(second.entries)).toBe(JSON.stringify(first.entries));
  });
});

describe("pattern scoping (FR-001/FR-024; US4 scenario 6)", () => {
  it("absent patterns mean the whole tree (FR-001's catch-all)", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(PATTERNS_EXPECTED);
    expectWireInvariants(run.entries);
  });

  it("a directory pattern keeps files at or under the prefix: src/utils does not match src/utils-extra", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root, ["src/utils"]);
    expect(entryProjection(run.entries)).toEqual(PATTERNS_UTILS_EXPECTED);
  });

  it("pattern normalization strips one leading ./ and one trailing /... (FR-001)", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root, ["./src/utils/..."]);
    expect(entryProjection(run.entries)).toEqual(PATTERNS_UTILS_EXPECTED);
  });

  it("an exact-file pattern matches that file alone", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root, ["src/nested.ts"]);
    expect(entryProjection(run.entries)).toEqual(PATTERNS_NESTED_EXPECTED);
  });

  it("patterns union across directory and exact-file forms", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root, ["src/utils", "src/nested.ts"]);
    expect(entryProjection(run.entries)).toEqual([
      ...PATTERNS_NESTED_EXPECTED,
      ...PATTERNS_UTILS_EXPECTED,
    ]);
  });

  it("a pattern set matching nothing yields empty results, never an error", async () => {
    const root = await patternsTree();
    const run = await coverageTree(root, ["docs"]);
    expect(run.entries).toEqual([]);
    // The document conforms; the request simply matched nothing — the
    // zero-conformance diagnostic must not fire (it counts document
    // shape, never this request's filters).
    expect(run.stderr()).toBe("");
  });

  it("null, empty-array, ./..., and ... patterns all mean the whole tree (FR-001 catch-alls)", async () => {
    const root = await patternsTree();
    for (const patterns of [null, [], ["./..."], ["..."]]) {
      const run = await coverageTree(root, patterns);
      expect(entryProjection(run.entries)).toEqual(PATTERNS_EXPECTED);
    }
  });
});

describe("per-entry tolerance (FR-026; US4 scenario 5)", () => {
  it("non-conforming file entries skip while the conforming entries report", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(root, toleranceDocument());
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(TOLERANCE_EXPECTED);
    expectWireInvariants(run.entries);
    // Some entries conform, so per-entry tolerance stays silent (the
    // zero-conformance diagnostic fires only when NONE do).
    expect(run.stderr()).toBe("");
  });

  it("the skip set is deterministic: repeat responses are byte-identical", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(root, toleranceDocument());
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(JSON.stringify(second.entries)).toBe(JSON.stringify(first.entries));
  });
});

describe("attribution-rule edge cases (FR-023; research R10)", () => {
  it('equal spans tie to the lexicographically smallest fnMap key: "10" before "2"', async () => {
    const root = await edgeCasesTree();
    const run = await coverageTree(root);
    expect(entryFor(run.entries, "tieTen", "src/tie.ts").total_stmts).toBe(1);
    expect(entryFor(run.entries, "tieTwo", "src/tie.ts").total_stmts).toBe(0);
  });

  it("smallest span wins over latest start when ranges overlap", async () => {
    const root = await edgeCasesTree();
    const run = await coverageTree(root);
    expect(entryFor(run.entries, "earlyNarrow", "src/overlap.ts").total_stmts).toBe(1);
    expect(entryFor(run.entries, "lateBroad", "src/overlap.ts").total_stmts).toBe(1);
    expect(entryFor(run.entries, "earlyNarrow", "src/overlap.ts").covered_stmts).toBe(
      1,
    );
    expect(entryFor(run.entries, "lateBroad", "src/overlap.ts").covered_stmts).toBe(0);
  });

  it("start_line comes from decl.start.line and end_line from loc.end.line", async () => {
    const root = await edgeCasesTree();
    const run = await coverageTree(root);
    const declared = entryFor(run.entries, "declaredLate", "src/decl-line.ts");
    expect(declared.start_line).toBe(4);
    expect(declared.end_line).toBe(6);
  });

  it("the exact edge-case entries, ordered by (file, start_line, function) — same-line ties by name", async () => {
    const root = await edgeCasesTree();
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(EDGE_CASES_EXPECTED);
    expectWireInvariants(run.entries);
  });
});

describe("root containment (FR-024; spec edge case)", () => {
  it("file keys not under the resolved root are skipped — including a prefix-sharing sibling", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(root, containmentDocument(root));
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(CONTAINMENT_EXPECTED);
    expectWireInvariants(run.entries);
    // The document conforms (inside.ts holds its shape); the escapes are
    // a legitimate empty-result cause, not a document problem — the
    // zero-conformance diagnostic must not fire.
    expect(run.stderr()).toBe("");
  });
});

describe("vitest v8 emitter shape (review fix: null end columns)", () => {
  it("a v8-shaped document with null end columns on every range reports its entries — never a silent empty result", async () => {
    const root = await makeTree({
      "src/v8-end-line.ts": V8_END_LINE_SOURCE,
      "src/v8.ts": V8_SOURCE,
    });
    await plantCoverageDocument(root, v8Document(root));
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual(V8_EXPECTED);
    expectWireInvariants(run.entries);
    // A fully conforming v8 document: no diagnostic.
    expect(run.stderr()).toBe("");
  });

  it("a statement on a null-columned end line attributes through the whole line — the end-of-line sentinel", async () => {
    const root = await makeTree({
      "src/v8-end-line.ts": V8_END_LINE_SOURCE,
      "src/v8.ts": V8_SOURCE,
    });
    await plantCoverageDocument(root, v8Document(root));
    const run = await coverageTree(root);
    const unbounded = entryFor(run.entries, "unboundedEnd", "src/v8-end-line.ts");
    expect(unbounded.total_stmts).toBe(2);
    expect(unbounded.covered_stmts).toBe(2);
  });

  it("repeat responses over the v8-shaped document are byte-identical (SC-006)", async () => {
    const root = await makeTree({
      "src/v8-end-line.ts": V8_END_LINE_SOURCE,
      "src/v8.ts": V8_SOURCE,
    });
    await plantCoverageDocument(root, v8Document(root));
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(JSON.stringify(second.entries)).toBe(JSON.stringify(first.entries));
  });
});

describe("zero-conformance diagnostic (review fix: the not-silent rung)", () => {
  it("a parseable document whose every file entry is non-conforming yields empty coverage plus exactly one stderr diagnostic line", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({
        "src/missing-s.ts": MISSING_S,
        "src/shapeless-fn.ts": SHAPELESS_FN,
      }),
    );
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping coverage document: no conforming file entries\n",
    );
  });

  it("the diagnostic is deterministic: repeat responses carry the identical line", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({ "src/shapeless-fn.ts": SHAPELESS_FN }),
    );
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(second.entries).toEqual([]);
    expect(second.stderr()).toBe(first.stderr());
  });
});

describe("coverage resource bounds (review fix: record caps and attribution work budget)", () => {
  it("a file entry over the fnMap record cap is skipped with one stderr line while conforming companions report", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({
        "src/fn-flood.ts": fnFloodCoverage(),
        "src/steady.ts": STEADY_COVERAGE,
      }),
    );
    const run = await coverageTree(root);
    expect(entryProjection(run.entries)).toEqual([
      {
        file: "src/steady.ts",
        function: "steady",
        start_line: 1,
        end_line: 3,
        covered_stmts: 1,
        total_stmts: 1,
        percentage: 100,
      },
    ]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping src/fn-flood.ts: coverage record budget exceeded\n",
    );
  });

  it("a file entry over the statementMap record cap is skipped with one stderr line", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({ "src/statement-flood.ts": statementFloodCoverage() }),
    );
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping src/statement-flood.ts: coverage record budget exceeded\n",
    );
  });

  it("the document-level work budget skips a later heavy entry that would exceed the remainder, while smaller entries still fit", {
    timeout: 30_000,
  }, async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({
        // 3000 × 5000 = 15,000,000 work: admitted (budget 25,000,000),
        // leaving 10,000,000.
        "src/early.ts": workHeavyCoverage(3000, 5000),
        // 1 × 1 = 1 work: still fits the remainder.
        "src/tiny.ts": STEADY_COVERAGE,
        // 15,000,000 exceeds the 9,999,999 remainder: skipped, one line.
        "src/late.ts": workHeavyCoverage(3000, 5000),
      }),
    );
    const run = await coverageTree(root);
    expect(run.entries.filter((entry) => entry.file === "src/late.ts")).toEqual([]);
    expect(run.entries.filter((entry) => entry.file === "src/early.ts")).toHaveLength(
      5000,
    );
    expect(run.entries.filter((entry) => entry.file === "src/tiny.ts")).toHaveLength(1);
    expectWireInvariants(run.entries);
    expect(run.stderr()).toBe(
      "reading-stone: skipping src/late.ts: attribution work budget exceeded\n",
    );
  });

  it("the skip set is deterministic: repeat responses over the budget document are byte-identical", {
    timeout: 30_000,
  }, async () => {
    const root = await makeTree({});
    await plantCoverageDocument(
      root,
      JSON.stringify({
        "src/early.ts": workHeavyCoverage(3000, 5000),
        "src/late.ts": workHeavyCoverage(3000, 5000),
      }),
    );
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(JSON.stringify(second.entries)).toBe(JSON.stringify(first.entries));
    expect(second.stderr()).toBe(first.stderr());
  });
});

describe("degradation ladder (FR-025; US4 scenarios 3-4)", () => {
  it("a root with no coverage/coverage-final.json reports empty coverage (US4 scenario 3)", async () => {
    const root = await makeTree({ "src/utils/math.ts": MATH_SOURCE });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    // Spec 006 FR-004: with no lcov either, one line names both paths.
    expect(run.stderr()).toBe(
      "reading-stone: no coverage artifact (coverage/coverage-final.json or coverage/lcov.info)\n",
    );
  });

  it.each([
    { condition: "an unparseable document", contents: '{"statementMap": ' },
    { condition: "a top-level JSON array", contents: "[]" },
    { condition: "a top-level JSON scalar", contents: "42" },
    { condition: "a top-level JSON null", contents: "null" },
  ])(
    "$condition reports empty coverage, never an error (US4 scenario 4)",
    async ({ contents }) => {
      const root = await makeTree({});
      await plantCoverageDocument(root, contents);
      const run = await coverageTree(root);
      expect(run.entries).toEqual([]);
      // These rungs never reach the document loop: silent by design.
      expect(run.stderr()).toBe("");
    },
  );

  it("an empty document ({}) reports empty coverage", async () => {
    const root = await makeTree({});
    await plantCoverageDocument(root, "{}");
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    // No keys: nothing conformed, but nothing failed to either — the
    // zero-conformance diagnostic fires only for a document with keys.
    expect(run.stderr()).toBe("");
  });

  it.skipIf(runningAsRoot)(
    "an unreadable document (chmod 000) is a bounded-reader skip: empty coverage plus one stderr diagnostic line",
    async () => {
      const root = await makeTree({});
      await plantCoverageDocument(root, "{}");
      const target = join(root, "coverage", "coverage-final.json");
      await chmod(target, 0o000);
      try {
        const run = await coverageTree(root);
        expect(run.entries).toEqual([]);
        // The artifact is read through the bounded safe reader (research
        // R10, contracts/coverage.md): a skipped read writes exactly one
        // diagnostic line to stderr.
        expect(run.stderr().trim().length).toBeGreaterThan(0);
      } finally {
        // Restore readability so afterEach teardown can never be blocked
        // by the mode bits.
        await chmod(target, 0o600);
      }
    },
  );
});

// ===========================================================================
// Spec 006 — lcov coverage input (T004, T009, T011; FR-001–FR-005;
// contracts/coverage.md). Every tracefile is hand-authored in the Bun or
// node:test shape; sources are planted because lcov functions come from the
// extraction table, never from the tracefile.
// ===========================================================================

const NO_ARTIFACT_LINE =
  "reading-stone: no coverage artifact (coverage/coverage-final.json or coverage/lcov.info)\n";

/** Joins source lines with a trailing newline; index + 1 is the line number. */
function source(...lines: string[]): string {
  return `${lines.join("\n")}\n`;
}

/** One lcov record from an SF path and [line, count] pairs. */
function lcovRecord(
  sourcePath: string,
  lines: ReadonlyArray<readonly [number, number]>,
): string {
  const das = lines.map(([line, count]) => `DA:${line},${count}`).join("\n");
  return `SF:${sourcePath}\n${das}${das.length > 0 ? "\n" : ""}end_of_record\n`;
}

const SIMPLE_SOURCE = source("export function a() {", "  return 1;", "}");

const LCOV_NESTED_SOURCE = source(
  "export function outer() {",
  "  const inner = () => {",
  "    return 1;",
  "  };",
  "  return inner();",
  "}",
);

/** Projects entries to [function, covered, total, percentage] for compact assertions. */
function counts(
  entries: readonly WireEntry[],
): Array<[string, number, number, number]> {
  return entries.map((entry) => [
    entry.function,
    entry.covered_stmts,
    entry.total_stmts,
    entry.percentage,
  ]);
}

describe("artifact selection (spec 006 FR-001; research R3, R7)", () => {
  it("neither artifact: empty coverage plus exactly one line naming both paths", async () => {
    const root = await makeTree({ "src/a.ts": SIMPLE_SOURCE });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(NO_ARTIFACT_LINE);
  });

  it("lcov only: entries come from the tracefile", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": lcovRecord("src/a.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(counts(run.entries)).toEqual([["a", 1, 1, 100]]);
    expect(run.stderr()).toBe("");
  });

  it("both artifacts: Istanbul wins and lcov is never read", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/coverage-final.json": "{}",
      "coverage/lcov.info": lcovRecord("src/a.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe("");
  });

  it("an unparseable Istanbul document next to a valid lcov: no fallback", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/coverage-final.json": '{"statementMap": ',
      "coverage/lcov.info": lcovRecord("src/a.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
  });
});

describe("lcov end-to-end (spec 006 US1; FR-001, FR-003)", () => {
  it("a Bun-shaped and a node:test-shaped tracefile over the same source yield identical entries", async () => {
    const bunRoot = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info":
        "TN:\nSF:src/a.ts\nFNF:1\nFNH:1\nDA:1,1\nDA:2,1\nDA:3,0\nLF:3\nLH:2\nend_of_record\n",
    });
    const nodeRoot = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": "",
    });
    // node:test keys SF absolutely and carries FN/FNDA/BRF/BRH records.
    await writeFile(
      join(nodeRoot, "coverage", "lcov.info"),
      `TN:\nSF:${join(nodeRoot, "src/a.ts")}\nFN:1,a\nFNDA:1,a\nFNF:1\nFNH:1\nBRF:0\nBRH:0\nDA:1,1\nDA:2,1\nDA:3,0\nLH:2\nLF:3\nend_of_record\n`,
    );
    const bun = await coverageTree(bunRoot);
    const node = await coverageTree(nodeRoot);
    expect(bun.entries).toEqual(node.entries);
    expect(bun.entries).toEqual([
      {
        file: "src/a.ts",
        function: "a",
        start_line: 1,
        end_line: 3,
        covered_stmts: 2,
        total_stmts: 3,
        percentage: 66.66666666666667,
      },
    ]);
  });

  it("SF paths under the request's symlinked root spelling resolve; paths outside the root skip", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "src/b.ts": SIMPLE_SOURCE,
    });
    const linkParent = await mkdtemp(join(tmpdir(), "reading-stone-link-"));
    registerCleanup(() => rm(linkParent, { recursive: true, force: true }));
    const linkRoot = join(linkParent, "linked");
    await symlink(root, linkRoot);
    await mkdir(join(root, "coverage"), { recursive: true });
    await writeFile(
      join(root, "coverage", "lcov.info"),
      lcovRecord(join(linkRoot, "src/a.ts"), [[2, 1]]) +
        lcovRecord(join(root, "src/b.ts"), [[2, 0]]) +
        lcovRecord("/definitely/outside/src/a.ts", [[2, 0]]) +
        lcovRecord("../escape.ts", [[1, 1]]),
    );
    const sink = memorySink();
    const result = extractEntries(
      await parseCoverage(linkRoot, undefined, sink.stream),
    );
    expect(
      result.map((entry) => [entry.file, entry.covered_stmts, entry.total_stmts]),
    ).toEqual([
      ["src/a.ts", 1, 1],
      ["src/b.ts", 0, 1],
    ]);
    expect(sink.text()).toBe("");
  });

  it("duplicate records and relative/absolute spellings of one file merge: a line counts once, covered if any count > 0", async () => {
    const root = await makeTree({ "src/a.ts": SIMPLE_SOURCE });
    await mkdir(join(root, "coverage"), { recursive: true });
    await writeFile(
      join(root, "coverage", "lcov.info"),
      lcovRecord("src/a.ts", [
        [1, 0],
        [2, 0],
      ]) +
        lcovRecord(join(root, "src/a.ts"), [
          [2, 4],
          [3, 0],
        ]),
    );
    const run = await coverageTree(root);
    expect(counts(run.entries)).toEqual([["a", 1, 3, 100 / 3]]);
  });

  it("patterns limit files exactly as complexity does", async () => {
    const root = await makeTree({
      "src/keep/a.ts": SIMPLE_SOURCE,
      "src/drop/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info":
        lcovRecord("src/keep/a.ts", [[2, 1]]) + lcovRecord("src/drop/a.ts", [[2, 1]]),
    });
    const run = await coverageTree(root, ["./src/keep/..."]);
    expect(run.entries.map((entry) => entry.file)).toEqual(["src/keep/a.ts"]);
  });

  it("an SF naming a test file or a missing file reports nothing, silently", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "src/a.test.ts": source("export function helper() {", "  return 1;", "}"),
      "coverage/lcov.info":
        lcovRecord("src/a.test.ts", [[2, 1]]) + lcovRecord("src/ghost.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe("");
  });

  it("a covered file's record that owns no DA line reports total 0 and percentage exactly 0", async () => {
    const root = await makeTree({
      "src/two.ts": source(
        "export function a() {",
        "  return 1;",
        "}",
        "export function b() {}",
      ),
      "coverage/lcov.info": lcovRecord("src/two.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(counts(run.entries)).toEqual([
      ["a", 1, 1, 100],
      ["b", 0, 0, 0],
    ]);
  });

  it("entries order by (file, start_line, function) and repeat runs are byte-identical", async () => {
    const root = await makeTree({
      "src/z.ts": SIMPLE_SOURCE,
      "src/m.ts": LCOV_NESTED_SOURCE,
      "coverage/lcov.info":
        lcovRecord("src/z.ts", [[2, 1]]) +
        lcovRecord("src/m.ts", [
          [5, 1],
          [3, 0],
          [2, 1],
        ]),
    });
    const first = await coverageTree(root);
    const second = await coverageTree(root);
    expect(JSON.stringify(first.entries)).toBe(JSON.stringify(second.entries));
    expect(
      first.entries.map((entry) => [entry.file, entry.start_line, entry.function]),
    ).toEqual([
      ["src/m.ts", 1, "outer"],
      ["src/m.ts", 2, "inner"],
      ["src/z.ts", 1, "a"],
    ]);
  });

  it("parity: (file, function, start_line) equals complexity's (file, name, line) for every covered file", async () => {
    const files = {
      "src/nested.ts": LCOV_NESTED_SOURCE,
      "src/shapes.ts": source(
        "export class Box {",
        "  constructor(private v: number) {}",
        "  get value() {",
        "    return this.v;",
        "  }",
        "  map(fn: (n: number) => number) {",
        "    return new Box(fn(this.v));",
        "  }",
        "}",
        "export const ops = { inc: (n: number) => n + 1, dec: (n: number) => n - 1 };",
        "export default function () {",
        "  return [1, 2].map((x) => x * 2);",
        "}",
      ),
    };
    const root = await makeTree({
      ...files,
      "coverage/lcov.info":
        lcovRecord("src/nested.ts", [[2, 1]]) + lcovRecord("src/shapes.ts", [[4, 1]]),
    });
    const coverageRun = await coverageTree(root);
    const complexity = (await computeComplexity(
      root,
      undefined,
      memorySink().stream,
    )) as ReadonlyArray<{
      file: string;
      name: string;
      line: number;
    }>;
    const fromCoverage = coverageRun.entries.map((entry) =>
      JSON.stringify([entry.file, entry.function, entry.start_line]),
    );
    const fromComplexity = complexity.map((entry) =>
      JSON.stringify([entry.file, entry.name, entry.line]),
    );
    expect(fromCoverage.length).toBeGreaterThan(0);
    expect(new Set(fromCoverage)).toEqual(new Set(fromComplexity));
  });
});

describe("line ownership — normative fixtures (spec 006 FR-002; US2 scenarios 1-6)", () => {
  async function ownership(
    text: string,
    lines: ReadonlyArray<readonly [number, number]>,
  ): Promise<Array<[string, number, number, number]>> {
    const root = await makeTree({
      "src/f.ts": text,
      "coverage/lcov.info": lcovRecord("src/f.ts", lines),
    });
    return counts((await coverageTree(root)).entries);
  }

  it("1. simple: 2 of 3 lines → 66.66666666666667", async () => {
    expect(
      await ownership(SIMPLE_SOURCE, [
        [1, 1],
        [2, 1],
        [3, 0],
      ]),
    ).toEqual([["a", 2, 3, 66.66666666666667]]);
  });

  it("2. nested multi-line: a nested record's first line is shared, its interior is its own", async () => {
    expect(
      await ownership(LCOV_NESTED_SOURCE, [
        [2, 1],
        [3, 0],
        [5, 1],
      ]),
    ).toEqual([
      ["outer", 2, 2, 100],
      ["inner", 1, 2, 50],
    ]);
  });

  it("3. one line, two records: both own it", async () => {
    expect(
      await ownership(
        source("export function outer() { const inner = () => 1; return inner(); }"),
        [[1, 1]],
      ),
    ).toEqual([
      // Same start line: the (file, start_line, function) order sorts by name.
      ["inner", 1, 1, 100],
      ["outer", 1, 1, 100],
    ]);
  });

  it("4. an unextracted callback folds into its enclosing record and yields no entry", async () => {
    expect(
      await ownership(
        source(
          "export function f(xs: number[]) {",
          "  return xs.map((x) => x * 2);",
          "}",
        ),
        [[2, 1]],
      ),
    ).toEqual([["f", 1, 1, 100]]);
  });

  it("5. siblings on one line both own it", async () => {
    expect(
      await ownership(
        source(
          "export const ops = { inc: (n: number) => n + 1, dec: (n: number) => n - 1 };",
        ),
        [[1, 0]],
      ),
    ).toEqual([
      ["dec", 0, 1, 0],
      ["inc", 0, 1, 0],
    ]);
  });

  it("6. a module-level DA line is owned by nothing", async () => {
    expect(
      await ownership(
        source("const x = 1;", "export function a() {", "  return x;", "}"),
        [
          [1, 1],
          [3, 0],
        ],
      ),
    ).toEqual([["a", 0, 1, 0]]);
  });

  it("a three-level chain: a line interior to b and first of c belongs to b and c, not a", async () => {
    expect(
      await ownership(
        source(
          "export function a() {",
          "  function b() {",
          "    const c = () => {",
          "      return 1;",
          "    };",
          "    return c();",
          "  }",
          "  return b();",
          "}",
        ),
        [
          [3, 1],
          [4, 0],
          [8, 1],
        ],
      ),
    ).toEqual([
      ["a", 1, 1, 100],
      ["b", 1, 1, 100],
      ["c", 1, 2, 50],
    ]);
  });
});

describe("lcov degradation ladder (spec 006 FR-004, FR-005; US3 scenarios 1-6)", () => {
  it("a tracefile over 16 MiB is never opened: empty coverage plus the reader's one line", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": "",
    });
    await truncate(join(root, "coverage", "lcov.info"), 16 * 1024 * 1024 + 1);
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping coverage/lcov.info: exceeds 16 MiB size limit\n",
    );
  });

  it("a symlinked tracefile is a bounded-reader skip", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "real.info": lcovRecord("src/a.ts", [[2, 1]]),
    });
    await mkdir(join(root, "coverage"), { recursive: true });
    await symlink(join(root, "real.info"), join(root, "coverage", "lcov.info"));
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe("reading-stone: skipping coverage/lcov.info: symlink\n");
  });

  it("invalid UTF-8 is a bounded-reader skip", async () => {
    const root = await makeTree({ "src/a.ts": SIMPLE_SOURCE });
    await mkdir(join(root, "coverage"), { recursive: true });
    await writeFile(
      join(root, "coverage", "lcov.info"),
      Buffer.from([0x53, 0x46, 0x3a, 0xff]),
    );
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping coverage/lcov.info: decode error\n",
    );
  });

  it("an empty tracefile is silent", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": "",
    });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe("");
  });

  it.skipIf(runningAsRoot)(
    "records present, none conforming: one line, and the analysis pipeline never starts",
    async () => {
      // A locked source would make the pipeline write its own skip line;
      // its absence proves prepareAnalysis never ran (FR-005).
      const root = await makeTree({
        "src/locked.ts": SIMPLE_SOURCE,
        "coverage/lcov.info": "SF:src/locked.ts\nDA:x,1\nend_of_record\n",
      });
      const locked = join(root, "src", "locked.ts");
      await chmod(locked, 0o000);
      try {
        const run = await coverageTree(root);
        expect(run.entries).toEqual([]);
        expect(run.stderr()).toBe(
          "reading-stone: skipping coverage/lcov.info: no conforming records\n",
        );
      } finally {
        await chmod(locked, 0o600);
      }
    },
  );

  it("one malformed record among good ones: the good ones report, silently", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "src/b.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": `${lcovRecord("src/a.ts", [[2, 1]])}SF:src/b.ts\nDA:2,-1\nend_of_record\n`,
    });
    const run = await coverageTree(root);
    expect(run.entries.map((entry) => entry.file)).toEqual(["src/a.ts"]);
    expect(run.stderr()).toBe("");
  });

  it("an unterminated final record is dropped with one line while complete records report", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "src/b.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": `${lcovRecord("src/a.ts", [[2, 1]])}SF:src/b.ts\nDA:2,1\n`,
    });
    const run = await coverageTree(root);
    expect(run.entries.map((entry) => entry.file)).toEqual(["src/a.ts"]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping coverage/lcov.info: unterminated final record\n",
    );
  });

  it("a lone unterminated record is truncation, not an emitter mismatch: only the unterminated line", async () => {
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "coverage/lcov.info": "SF:src/a.ts\nDA:2,1\n",
    });
    const run = await coverageTree(root);
    expect(run.entries).toEqual([]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping coverage/lcov.info: unterminated final record\n",
    );
  });

  it("a file over the distinct-DA-line cap is skipped with the record-budget line", async () => {
    const flood = Array.from({ length: 50_001 }, (_, index) => [index + 1, 1] as const);
    const root = await makeTree({
      "src/a.ts": SIMPLE_SOURCE,
      "src/flood.ts": SIMPLE_SOURCE,
      "coverage/lcov.info":
        lcovRecord("src/flood.ts", flood) + lcovRecord("src/a.ts", [[2, 1]]),
    });
    const run = await coverageTree(root);
    expect(run.entries.map((entry) => entry.file)).toEqual(["src/a.ts"]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping src/flood.ts: coverage record budget exceeded\n",
    );
  });

  it("the shared work budget skips a file that would exceed the remainder; later smaller files still report", {
    timeout: 60_000,
  }, async () => {
    const functions = (count: number): string =>
      source(
        ...Array.from(
          { length: count },
          (_, index) => `export function f${index}() {}`,
        ),
      );
    const manyLines = Array.from(
      { length: 50_000 },
      (_, index) => [index + 1, 0] as const,
    );
    // Charged in sorted relPath order: a (50,000 × 400 = 20M) fits, b
    // (50,000 × 200 = 10M) exceeds the 5M remainder, c (1 × 1) fits.
    const root = await makeTree({
      "src/a.ts": functions(400),
      "src/b.ts": functions(200),
      "src/c.ts": SIMPLE_SOURCE,
      "coverage/lcov.info":
        lcovRecord("src/c.ts", [[2, 1]]) +
        lcovRecord("src/b.ts", manyLines) +
        lcovRecord("src/a.ts", manyLines),
    });
    const run = await coverageTree(root);
    const files = [...new Set(run.entries.map((entry) => entry.file))];
    expect(files).toEqual(["src/a.ts", "src/c.ts"]);
    expect(run.stderr()).toBe(
      "reading-stone: skipping src/b.ts: attribution work budget exceeded\n",
    );
  });
});
