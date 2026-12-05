---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

A shulker box a player places now faces the face they clicked, as Java does, so one placed against a wall opens away from it instead of upward. The container family writes the facing into the block entity's `facing` byte, which the block entity record keeps as Bedrock's own tag, so it survives a save and a Bedrock client draws it. A Java client is sent the same facing as the block state's `facing`, in chunks and in block updates.
