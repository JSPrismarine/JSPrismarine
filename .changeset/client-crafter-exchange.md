---
'@jsprismarine/client': patch
---

Add the `toggle-crafter-slot` exchange scenario, which turns a crafter's middle slot off and on again and records the `BlockActorData` the server answers each toggle with. The client decodes `BlockActorData`, and an exchange subject can name an NBT compound's tag, as in `actorDataTags.children.disabled_slots`.
