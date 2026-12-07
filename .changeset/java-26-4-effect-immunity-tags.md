---
'@jsprismarine/prismarine': patch
'@jsprismarine/entities': patch
---

A server running Java 26.4 reads each effect immunity from the entity type tags 26.4 adds, `immune_to_poison`, `immune_to_regeneration`, `immune_to_wither`, `immune_to_weakness` and `immune_to_freezing`, and no longer refuses a spider poison or a wither skeleton wither by its type alone, so a datapack that edits a tag decides the immunity. Freezing damage passes by a type in `immune_to_freezing` as it does by one in 26.3's `freeze_immune_entity_types`; `@jsprismarine/entities` exports both as `FREEZE_IMMUNE_TAGS`, which replaces `FREEZE_IMMUNE_TAG`. From 26.4 Release Candidate 1, a burning body does not freeze, and a fireball, wither skull or wind charge more than 30 blocks above the highest block is removed, a large fireball, wither skull or wind charge exploding first.
