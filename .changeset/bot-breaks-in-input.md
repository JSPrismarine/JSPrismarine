---
'@jsprismarine/client': patch
---

The `break` bot behavior no longer gets bots disconnected by the Bedrock Dedicated Server. It starts the break in the tick's `PlayerAuthInput` and finishes it with a `CreativeDestroyBlock` action on the next tick, where it used to send the start, swing and stop as `PlayerActionPacket`s, which the server disconnects a client for. It also aims at the block the bot stands on, not the air at its feet. Behaviors can add block actions to the tick's input with the new `blockAction` on their context.
