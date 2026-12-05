---
'@jsprismarine/commands': patch
---

`/clone … filtered` now takes its filter block and copies only the blocks that match it, with the states the filter lists. It reads Bedrock's `filtered <cloneMode> <tileName> [blockStates]` and Java's `filtered <filter> [mode]`, and refuses `filtered` with no block as a syntax error instead of copying nothing. A Java block predicate now refuses an id no block has, as Java's `Unknown block type` does.
