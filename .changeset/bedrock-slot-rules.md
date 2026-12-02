---
'@jsprismarine/prismarine': patch
---

A Bedrock client's `ItemStackRequest` is held to what a slot takes, as a Java click is: a furnace's fuel slot takes only fuel and one empty bucket, a beacon's payment slot one payment item, an enchanting table's lapis slot only lapis and its item slot one item, a brewing stand's bottle slots one potion each and its fuel slot only fuel, an armor slot one piece of what is worn there, and a shulker box no shulker box. A move a slot refuses is answered with `CANNOT_PLACE_ITEM`, as the pinned servers answer it. Where those servers take what a Java click may not, a Bedrock request is taken too: a stack in a cooking station's result slot, anything in a brewing stand's ingredient slot and a stack in a crafter's slot that is turned off. A brewing stand's bottle slots take no glass bottle from a Bedrock client, as the pinned servers refuse one.
