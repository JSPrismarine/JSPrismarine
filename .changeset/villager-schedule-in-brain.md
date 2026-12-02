---
'@jsprismarine/entity-brains': minor
'@jsprismarine/prismarine': patch
---

A villager's brain now reads its schedule only where Java's does: once when the brain is built, and then from its own behaviors. The host used to read it every tick, which pulled a panicking villager back to its schedule once a second and restarted its flight. `ResetRaidStatus` now takes a villager out of a raid that is over, and `VillagerRaidEffect` no longer has a `reset_status` member.
