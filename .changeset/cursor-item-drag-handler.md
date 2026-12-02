---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

Handle `ServerboundCursorItemDragPacket`, which a protocol 2225 client sends when it starts or stops
splitting a stack across slots by dragging. The server had no handler for it and logged a
`prismarine-no-handler` error on every drag. The packet only marks the drag's ends, since the item
moves arrive as item stack requests, so the handler logs it at debug level. The protocol package
now exports the packet's module.
