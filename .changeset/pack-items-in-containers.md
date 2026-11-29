---
'@jsprismarine/prismarine': patch
---

Keep a pack's items and blocks in a chest. A pack block's item was dropped every time the chest was read, because the content holds it only as a block type. A pack item put in a chest, or read back from a player record or given by a command, went to the client as the empty slot, because its number exists only in the join payloads. A stack of a pack item now goes out under the number the client's item registry gave it.
