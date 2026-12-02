---
'@jsprismarine/prismarine': patch
---

Java clients now draw baby mobs with the baby model. The server never sent the type's `DATA_BABY_ID` field, so a Java client drew a baby zombie, piglet or any other baby as the adult. `ShownEntityState` gains an optional `baby` field, which `shownEntityStateOf` reads from the Bedrock `BABY` flag.
