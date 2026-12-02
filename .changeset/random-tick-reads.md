---
'@jsprismarine/prismarine': patch
---

Random ticks check less per section. The section reader checks the content build and the block schema revision once a tick rather than for every section a tick draws from, and a sub chunk's storage decodes a packed palette index with integer arithmetic and per-width tables rather than a floating point division.
