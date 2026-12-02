---
'@jsprismarine/prismarine': patch
---

A Bedrock client numbers a brewing stand's ingredient 0 and its bottles 1 to 3, and names a crafter's slots under `LEVEL_ENTITY_CONTAINER`. The server numbered and named them its own way, so a Bedrock client could not put an ingredient or a third bottle in a brewing stand or anything in a crafter, and saw a brewing stand's bottles a slot off.
