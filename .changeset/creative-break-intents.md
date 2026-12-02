---
'@jsprismarine/prismarine': minor
---

A Bedrock creative break now matches the pinned server of protocol 2225. A creative player's `StartDestroyBlock` in `PlayerAuthInput` breaks the block, and an input that carries `CreativeDestroyBlock` in its block actions is dropped. `PlayerActionPacket` is decoded by the new `PlayerActionDecoder` into intents, which replaces `PlayerActionHandler`. `PlayerAuthInputHandler` decodes its block actions through the same function. `DecodeView` gains `serverTimedBreaking`, and `viewOf` takes the handler context.
