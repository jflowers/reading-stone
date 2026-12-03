# Requirements Quality Checklist: lcov Coverage Input

**Purpose**: Requirements-quality review of `specs/006-lcov-coverage-input/spec.md` before implementation.

**Created**: 2026-12-03

**Feature**: [spec.md](../spec.md)

**Review Ownership**: Reviewer-owned. Mark `[x]` only when the reviewer judges the criterion satisfied. The author's self-assessment is in Notes.

## Completeness

- [ ] CHK001 Every FR (FR-001–FR-009) traces to an acceptance scenario, edge case, or bookkeeping task.
- [ ] CHK002 Artifact precedence is pinned for all four presence combinations and for a present-but-invalid Istanbul artifact.
- [ ] CHK003 The attribution rule covers every shared-line shape: one-line nested, nested first/last line, siblings on one line, unextracted callbacks, module-level lines.
- [ ] CHK004 Truncated and oversized lcov each have a pinned result and diagnostic.
- [ ] CHK005 Behavior for discovered files without coverage is pinned and consistent with the Istanbul path and Gaze's scoring.
- [ ] CHK006 Every amended spec 002 item (FR-023–FR-026, Assumption 5, contracts/coverage.md) has a restatement here and a pointer task.

## Consistency

- [ ] CHK007 The FR-025 conflict-resolution record still reads "consumption, never production" and names lcov.
- [ ] CHK008 lcov bounds reuse the existing caps, budget, and diagnostic strings.
- [ ] CHK009 Normative fixture values in spec US2, contracts/coverage.md, and quickstart.md agree.

## Clarity

- [ ] CHK010 No `[NEEDS CLARIFICATION]` markers remain.
- [ ] CHK011 The `DA` conformance grammar is precise enough to decide any line.

## Testability

- [ ] CHK012 Each user story has an independent test.
- [ ] CHK013 Parity with `complexity` is stated as an assertion, not an assumption.

## Notes

- Author self-check (2026-12-03): all items believed satisfied; left unchecked for the reviewer.
- Open for reviewer judgment: Assumption 4's over-credit of nested boundary lines; no lcov fallback when the Istanbul artifact is present but unusable (Clarifications Q1).
