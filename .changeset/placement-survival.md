---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Refuse a placement Java's item refuses. A new `survivesPlacement` block hook answers whether a block would stay where it goes. Every family with an `onPlace` or neighbor rule implements it by running those rules in a scratch world, and the server keeps the item in hand when the answer is no. So a door, torch, rail, wire or plant with nothing to hold it is no longer placed. A door is also refused under a block that does not give way, instead of overwriting it. Seagrass and kelp go down only in water. A sea pickle is placed dead out of water, and it and seagrass stand on stone as on sand. A torch picks floor or wall from the player's look, as Java's does. Bamboo and kelp blocks no longer break without soil under them, and the bamboo shelf acts as a shelf.
