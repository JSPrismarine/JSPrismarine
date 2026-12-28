---
'@jsprismarine/prismarine': patch
---

Do not send an empty `TextPacket` from `sendText`. A custom command that answers with an empty message (such as `/hub` returning `success('')`) routed feedback through `sendText('')`, which produced a `TextPacket` whose body carried an empty message string. The Bedrock client rejects a `TextPacket` with an empty string as malformed and disconnects the player. `sendText` now returns early when the text component resolves to no content.
