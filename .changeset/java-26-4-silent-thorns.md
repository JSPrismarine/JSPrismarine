---
'@jsprismarine/prismarine': patch
---

A blow of Thorns plays Java's thorns sound where the entity it hurt stands, beside the entity's own hurt or death sound, even when absorption takes the whole blow, and not when a totem of undying saves the entity. An entity keeps Java's `Silent` flag: `/summon` and `/data` read and write it, it is saved with the entity, and clients see it as Bedrock's `SILENT` actor flag and Java's silent entity data. On Java 26.4 a silent entity plays no thorns sound; on 26.3 it still plays one.
