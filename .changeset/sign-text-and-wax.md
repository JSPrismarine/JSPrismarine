---
'@jsprismarine/prismarine': patch
---

Store the text a player writes on a sign, taken from the client's `BlockActorDataPacket`, and write a sign's faces, colors, glow and wax into Bedrock's own `FrontText`, `BackText` and `IsWaxed` tags, so other players and the save see them. A waxed sign takes no edit.
