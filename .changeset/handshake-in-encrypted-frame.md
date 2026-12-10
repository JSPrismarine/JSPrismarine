---
'@jsprismarine/prismarine': patch
---

A Bedrock login with an identity key now finishes only on a `ClientToServerHandshake` that arrives in an encrypted frame. The dispatcher drops the rest of a frame once a packet in it turns encryption on, so a handshake batched in the clear behind a recorded `Login` no longer admits whoever replayed that login.
