// lcov tracefile grammar for src/lcov.ts (spec 006 T002; FR-001, FR-004;
// data-model.md LcovRecord; research R2, R5). parseLcov is pure, so every
// case here is a literal tracefile string.

import { describe, expect, it } from "vitest";
import { type LcovDocument, parseLcov } from "../src/lcov.js";

/** Projects a parse to plain data: [sourcePath, [line, covered][]] per record. */
function shape(document: LcovDocument): Array<[string, Array<[number, boolean]>]> {
  return document.records.map((record) => [record.sourcePath, [...record.lines]]);
}

describe("record grammar (data-model.md)", () => {
  it("parses SF, DA, and end_of_record into one record", () => {
    const parsed = parseLcov("SF:src/a.ts\nDA:1,1\nDA:2,0\nend_of_record\n");
    expect(shape(parsed)).toEqual([
      [
        "src/a.ts",
        [
          [1, true],
          [2, false],
        ],
      ],
    ]);
    expect(parsed.recordCount).toBe(1);
    expect(parsed.unterminated).toBe(false);
  });

  it("a Bun-shaped tracefile (no FN/FNDA) and a node:test-shaped one (FN/FNDA/BRDA) parse identically", () => {
    const bun =
      "TN:\nSF:src/a.ts\nFNF:1\nFNH:1\nDA:1,3\nDA:2,0\nLF:2\nLH:1\nend_of_record\n";
    const node = [
      "TN:",
      "SF:/abs/src/a.ts",
      "FN:1,a",
      "FNDA:3,a",
      "FNF:1",
      "FNH:1",
      "BRDA:1,0,0,1",
      "BRF:1",
      "BRH:1",
      "DA:1,3",
      "DA:2,0",
      "LH:1",
      "LF:2",
      "end_of_record",
    ].join("\n");
    expect(shape(parseLcov(bun))[0]?.[1]).toEqual(shape(parseLcov(node))[0]?.[1]);
  });

  it("accepts a DA checksum field and ignores it", () => {
    expect(shape(parseLcov("SF:a.ts\nDA:4,2,abc123==\nend_of_record\n"))).toEqual([
      ["a.ts", [[4, true]]],
    ]);
  });

  it("accepts CRLF line endings", () => {
    expect(shape(parseLcov("SF:a.ts\r\nDA:1,0\r\nend_of_record\r\n"))).toEqual([
      ["a.ts", [[1, false]]],
    ]);
  });

  it("a repeated DA line ORs its coverage and counts once", () => {
    const parsed = parseLcov(
      "SF:a.ts\nDA:1,0\nDA:1,5\nDA:2,1\nDA:2,0\nend_of_record\n",
    );
    expect(shape(parsed)).toEqual([
      [
        "a.ts",
        [
          [1, true],
          [2, true],
        ],
      ],
    ]);
  });

  it("ignores blank, TN, VER, unknown lines, and DA/end_of_record outside a record", () => {
    const parsed = parseLcov(
      "VER:2\nTN:x\n\nDA:1,1\nend_of_record\nSF:a.ts\n\nWHATEVER\nDA:1,1\nend_of_record\nDA:9,9\n",
    );
    expect(shape(parsed)).toEqual([["a.ts", [[1, true]]]]);
    expect(parsed.recordCount).toBe(1);
    expect(parsed.unterminated).toBe(false);
  });

  it("keeps records in document order, duplicates included (the caller merges)", () => {
    const parsed = parseLcov(
      "SF:b.ts\nDA:1,1\nend_of_record\nSF:a.ts\nend_of_record\nSF:b.ts\nDA:2,0\nend_of_record\n",
    );
    expect(parsed.records.map((record) => record.sourcePath)).toEqual([
      "b.ts",
      "a.ts",
      "b.ts",
    ]);
    expect(parsed.recordCount).toBe(3);
  });

  it("empty text yields no records and is not unterminated", () => {
    expect(parseLcov("")).toEqual({ records: [], recordCount: 0, unterminated: false });
  });
});

describe("per-record tolerance (FR-004)", () => {
  it.each([
    ["line 0", "DA:0,1"],
    ["a negative line", "DA:-1,1"],
    ["a non-digit line", "DA:x,1"],
    ["a non-digit count", "DA:1,y"],
    ["a negative count", "DA:1,-1"],
    ["a missing count", "DA:1"],
    ["an unsafe line", "DA:9007199254740993,1"],
    ["an unsafe count", "DA:1,9007199254740993"],
  ])(
    "a DA with %s makes its record non-conforming while the others report",
    (_label, da) => {
      const parsed = parseLcov(
        `SF:bad.ts\nDA:1,1\n${da}\nend_of_record\nSF:good.ts\nDA:1,1\nend_of_record\n`,
      );
      expect(shape(parsed)).toEqual([["good.ts", [[1, true]]]]);
      expect(parsed.recordCount).toBe(2);
    },
  );

  it("an empty SF path is non-conforming", () => {
    const parsed = parseLcov("SF:\nDA:1,1\nend_of_record\n");
    expect(parsed.records).toEqual([]);
    expect(parsed.recordCount).toBe(1);
  });

  it("an SF before the open record's end_of_record discards the open record", () => {
    const parsed = parseLcov("SF:cut.ts\nDA:1,1\nSF:next.ts\nDA:2,1\nend_of_record\n");
    expect(shape(parsed)).toEqual([["next.ts", [[2, true]]]]);
    expect(parsed.recordCount).toBe(2);
    expect(parsed.unterminated).toBe(false);
  });

  it("an input ending inside a record drops that record and flags unterminated", () => {
    const parsed = parseLcov("SF:a.ts\nDA:1,1\nend_of_record\nSF:b.ts\nDA:1,1\n");
    expect(shape(parsed)).toEqual([["a.ts", [[1, true]]]]);
    expect(parsed.recordCount).toBe(2);
    expect(parsed.unterminated).toBe(true);
  });
});
