---
'@jsprismarine/protocol': patch
---

Export `rotationByteOf` from `bedrock/wire/definitions/movement`: the byte an angle in degrees goes on the wire as in the movement packets, so a caller can tell whether two angles reach a client as the same one.
