# Quickstart: lcov Coverage Input

Validates the feature by hand once implemented. Fixtures used by the
automated suites are hand-authored; this walk-through uses a real Bun
run.

## 1. Build reading-stone

```bash
npm ci && npm run build
```

## 2. Fixture tree

```bash
TREE=$(mktemp -d)
mkdir -p "$TREE/src" "$TREE/coverage"
cat > "$TREE/src/outer.ts" <<'EOF'
export function outer() {
  const inner = () => {
    return 1;
  };
  return inner();
}
EOF
cat > "$TREE/coverage/lcov.info" <<'EOF'
TN:
SF:src/outer.ts
FNF:2
FNH:1
DA:2,1
DA:3,0
DA:5,1
LF:3
LH:2
end_of_record
EOF
```

## 3. Request coverage and complexity

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"root_path":"'"$TREE"'"}}' \
  "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"coverage\",\"params\":{\"root_path\":\"$TREE\"}}" \
  "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"complexity\",\"params\":{\"root_path\":\"$TREE\"}}" \
  | node dist/main.js --stdio
```

Expected `coverage` result (US2 scenario 2):

```json
{"functions":[
 {"covered_stmts":2,"end_line":6,"file":"src/outer.ts","function":"outer","percentage":100,"start_line":1,"total_stmts":2},
 {"covered_stmts":1,"end_line":4,"file":"src/outer.ts","function":"inner","percentage":50,"start_line":2,"total_stmts":2}
]}
```

Each `(file, function, start_line)` equals a `complexity` entry's
`(file, name, line)`.

## 4. Precedence

```bash
echo '{}' > "$TREE/coverage/coverage-final.json"
```

Re-run step 3: `coverage` now returns `{"functions":[]}` — the Istanbul
artifact is present and wins, even though it is empty.

## 5. Degradation

- Delete both artifacts: empty result, one stderr line naming both
  paths.
- Remove the final `end_of_record`: empty result plus
  `reading-stone: skipping coverage/lcov.info: unterminated final record`.

## 6. Real Bun project (SC-005)

In a `bun:test` repository without c8:

```bash
bun test --coverage --coverage-reporter=lcov
gaze crap ./...
```

With gaze 2.7.1 configured to use the locally built reading-stone,
covered functions report non-zero line coverage. Record the run in the
implementation PR.
