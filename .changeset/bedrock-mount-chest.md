---
'@jsprismarine/prismarine': patch
'@jsprismarine/client': patch
---

A Bedrock player can use the chest of a chested donkey or llama. The mount's screen now sends its container whole in the mount's own order, the donkey's saddle at 0 and the llama's carpet at 0 with the chest after, and a request that names a slot under `LEVEL_ENTITY_CONTAINER` reaches that container slot, as the pinned Bedrock Dedicated Servers number them. A slot past the container is refused as one that takes nothing. New `chest-donkey` and `chest-llama` exchanges check both.
