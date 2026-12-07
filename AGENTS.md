# wb-order-tag-demo — Agent Collaboration Contract

- Runtime: Node.js ESM (zero external dependencies).
- Single deterministic test command: `node --test` (or `npm test`).
- Governed by `workbench-core` MCP:
  - Keep changes minimal and strictly aligned with locked acceptance criteria (`AC-*`).
  - Never modify `.workbench/` baseline lock files during `build` or `verify`.
  - Report `verify` completion with explicit `verification` (`result: "PASS" | "FAIL"` and 1:1 `acResults`).
