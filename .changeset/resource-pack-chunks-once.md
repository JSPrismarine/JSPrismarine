---
'@jsprismarine/prismarine': patch
---

A Bedrock client is sent each chunk of a resource pack once, and only of the packs its `SendPacks` response named. A request for a chunk it was already sent, or of a pack it did not ask to download, disconnects it with the resource pack reason.
