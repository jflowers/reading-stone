/**
 * The lcov tracefile parser (spec 006 FR-001 and FR-004; research R2 and
 * R5; data-model.md's LcovRecord grammar). A pure function of the artifact
 * text: no I/O and no knowledge of the analysis root. `src/coverage.ts`
 * reads `<root>/coverage/lcov.info` through the bounded safe reader, hands
 * the text here, and owns path resolution, attribution, bounds, and
 * diagnostics.
 *
 * Only three record lines carry meaning: `SF:<path>` opens a record,
 * `DA:<line>,<count>[,<checksum>]` records one line's execution count, and
 * `end_of_record` closes the record. Every other line — blank, `TN:`,
 * `VER:`, `FN`/`FNDA`/`FNF`/`FNH`, `BRDA`/`BRF`/`BRH`, `LF`/`LH`, and
 * anything unknown — is ignored. Function boundaries never come from `FN`
 * records: Bun omits them, and the extraction table `complexity` reports
 * is the function set for both runners (spec 006 FR-001).
 *
 * Tolerance (the spec 002 FR-026 precedent, per record): a malformed `DA`
 * line, an empty `SF` path, or a new `SF` before the open record's
 * `end_of_record` makes that one record non-conforming; the other records
 * still report. A record still open at end of input is the signature of an
 * interrupted writer — it is dropped and flagged through `unterminated`,
 * so the caller can write its one diagnostic line (research R5).
 *
 * The artifact is untrusted input (Constitution Principle V): the numeric
 * patterns are anchored and digit-only (no backtracking hazard), and both
 * numbers must be safe integers after conversion. Memory: the parse holds
 * one map per conforming record and one entry per distinct `DA` line before
 * the caller's per-file caps apply — bounded by the 16 MiB read cap, a
 * transient amplification comparable to the Istanbul path's `JSON.parse`
 * of the same budget, released when the request returns.
 */

/**
 * One conforming lcov record (data-model.md LcovRecord): the `SF` path
 * verbatim and its `DA` lines, each mapped to whether any of its counts was
 * greater than zero. A line repeated inside the record ORs its coverage.
 */
export interface LcovRecord {
  readonly sourcePath: string;
  readonly lines: ReadonlyMap<number, boolean>;
}

/** The parsed tracefile: conforming records plus the diagnostic counters. */
export interface LcovDocument {
  /** Conforming, terminated records in document order. */
  readonly records: readonly LcovRecord[];
  /** Records opened by an `SF:` line, conforming or not. */
  readonly recordCount: number;
  /** Whether the input ended inside an open record (which was dropped). */
  readonly unterminated: boolean;
}

/** `DA:<line>,<count>` with an optional third, ignored checksum field. */
const DA_LINE = /^DA:([1-9][0-9]*),([0-9]+)(?:,.*)?$/;

/** The record a parse has open: its path, lines, and conformance so far. */
interface OpenRecord {
  readonly sourcePath: string;
  readonly lines: Map<number, boolean>;
  conforming: boolean;
}

/**
 * Parses one lcov tracefile (data-model.md grammar). Never throws.
 *
 * @param text The artifact's decoded text; LF or CRLF line endings.
 * @returns The conforming records, the number of records opened, and
 * whether the input ended inside an open record.
 */
export function parseLcov(text: string): LcovDocument {
  const records: LcovRecord[] = [];
  let recordCount = 0;
  let open: OpenRecord | null = null;
  for (const rawLine of text.split("\n")) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line.startsWith("SF:")) {
      // A new SF inside an open record: the open record never terminated,
      // so it is non-conforming and simply discarded.
      recordCount += 1;
      const sourcePath = line.slice(3);
      open = { sourcePath, lines: new Map(), conforming: sourcePath.length > 0 };
      continue;
    }
    if (open === null) {
      continue; // TN:, VER:, stray DA/end_of_record, blanks outside a record.
    }
    if (line === "end_of_record") {
      if (open.conforming) {
        records.push({ sourcePath: open.sourcePath, lines: open.lines });
      }
      open = null;
      continue;
    }
    if (line.startsWith("DA:")) {
      const parsed = parseDaLine(line);
      if (parsed === null) {
        open.conforming = false;
        continue;
      }
      const [lineNumber, covered] = parsed;
      open.lines.set(lineNumber, (open.lines.get(lineNumber) ?? false) || covered);
    }
  }
  return { records, recordCount, unterminated: open !== null };
}

/**
 * Validates one `DA` line: a positive line number and a non-negative count,
 * both decimal and both safe integers.
 *
 * @param line One `DA:` line without its line terminator.
 * @returns `[line, covered]`, or null when the line does not conform.
 */
function parseDaLine(line: string): readonly [number, boolean] | null {
  const match = DA_LINE.exec(line);
  if (match === null) {
    return null;
  }
  const lineNumber = Number(match[1]);
  const count = Number(match[2]);
  if (!Number.isSafeInteger(lineNumber) || !Number.isSafeInteger(count)) {
    return null;
  }
  return [lineNumber, count > 0];
}
