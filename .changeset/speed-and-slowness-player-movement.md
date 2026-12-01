---
'@jsprismarine/protocol': patch
'@jsprismarine/client': patch
'@jsprismarine/prismarine': patch
---

A player under Speed or Slowness is sent its `minecraft:movement` with the effect applied, and a `MovementSpeed` or `MovementSlowdown` modifier for each, worked out in 32-bit floats as each pinned Bedrock Dedicated Server sends it. The server keeps the base value, and sends the movement again whenever either effect is given, changed or taken away (#4016).

`Attribute` carries the modifiers an `AttributeData` lists: the constructor takes `modifiers`, `getModifiers` returns them, and `networkSerialize` and `networkDeserialize` write and read them instead of an empty list. The client's exchange scenarios add `speed-and-slowness`.
