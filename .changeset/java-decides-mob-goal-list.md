---
'@jsprismarine/prismarine': patch
'@jsprismarine/entity-goals': patch
'@jsprismarine/bedrock-data': patch
---

Java's goal capture now decides which goals a vanilla mob runs, as ADR 0034 records, where before it decided only their numbers. The server adds each goal a mob's Java class registers that its Bedrock file runs nothing for, at Java's priority and with Java's arguments: zombies, husks and zombie villagers walk through villages at night, a vindicator in a patrol holds its ground, and a drowned walks to the beach at night through the new `jsprismarine:behavior.drowned_go_to_beach` goal. The camel and the camel husk lose the idling, tempting, breeding and sitting goals Java's empty `Camel.registerGoals` never runs, so their brain alone idles, tempts and breeds them. `@jsprismarine/entity-goals` adds `missingJavaGoals`, translations for `move_through_village` and `hold_ground`, and the `./goals/drownedBeach` export. `java_entity_goals` in `@jsprismarine/bedrock-data` now lists every Java mob type, with an empty list for one whose class registers no goals.
