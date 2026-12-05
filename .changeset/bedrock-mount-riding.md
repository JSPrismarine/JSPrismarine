---
'@jsprismarine/client': patch
'@jsprismarine/prismarine': patch
---

A Bedrock player riding a horse can jump it and open its inventory. Letting go of a held jump leaps a saddled mount that can jump, and the inventory key opens the tamed mount's screen with `UpdateEquip` and its saddle and armor slots, as the pinned servers open it. Taking the saddle out or putting it back goes through the mount's slots, so it unsaddles or saddles the horse. A rider's seat offset is summed in 32-bit floats, as Bedrock Dedicated Server sends it. The client decodes `UpdateEquip`, and a new `ride-horse` exchange saddles, rides, jumps and opens a horse.
