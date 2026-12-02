---
'@jsprismarine/protocol': minor
'@jsprismarine/prismarine': minor
---

The Java presenter now looks up every `Set Entity Metadata` field by the entity's Java type in `ENTITY_DATA`, so it no longer sends a field to a type that does not have it. An entity that Java does not treat as living gets no health and no death event when it dies. `JavaEntityDataIndex` is removed: look fields up with `ENTITY_DATA.fieldOf` instead. `javaEntityDataOf` and `javaSkinPartsOf` now take the Java type the entity was shown as.
