---
'@jsprismarine/block-behaviors': patch
---

Read a piston head's facing the way its base does, with Bedrock's horizontal values reversed: a horizontal head now stays on its own piston and goes when that piston does, and an extended horizontal piston no longer moves when another piston pushes it. A head also needs a base of its own kind facing its way, as Java's `PistonHeadBlock.isFittingBase` asks.
