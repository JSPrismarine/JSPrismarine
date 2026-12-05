---
'@jsprismarine/prismarine': patch
'@jsprismarine/engine-systems': patch
---

A random tick draw costs less. A draw that lands on a block that takes no tick, which is most of them, now reads the block's palette slot and the cached answer for it, and no longer the palette. A section's palette is read once for all its draws. The engine and the world no longer build a new closure for each chunk every tick. The draws, their order and what they tick are unchanged.
