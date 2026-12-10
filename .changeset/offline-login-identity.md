---
'@jsprismarine/prismarine': patch
---

A Bedrock login whose identity is not a uuid, which an offline login's `SelfSignedId` can be, is refused with `Invalid identity!` instead of throwing and leaving the connection open.
