---
'@jsprismarine/block-behaviors': patch
---

A grass or mycelium block's random tick reads the block above each block it checks once instead of twice, and reads no liquid layer under an opaque block. On a flat world's lawn a tick now makes 7 block reads and 1 liquid read where it made 10 and 3. Where grass lives, dies and spreads is unchanged.
