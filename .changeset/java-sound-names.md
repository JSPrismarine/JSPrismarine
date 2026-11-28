---
'@jsprismarine/mapping': patch
'@jsprismarine/item-behaviors': patch
'@jsprismarine/prismarine': patch
---

Item sounds play on Bedrock clients. The mapping package generates a `sounds.json` table of the Java sound events Bedrock defines a sound for, read from GeyserMC's sound mappings and checked against the bedrock-samples sound definitions, and `@jsprismarine/mapping/soundMapping` exports `javaSoundToBedrock` over it. The server sends a named sound that is a Java sound event, such as `minecraft:item.bottle.fill`, as the Bedrock sound it plays as, `bottle.fill`. Before, a Bedrock client heard nothing for most of them. The mace, shears and lead behaviors name the Java sound events they play. A goat horn plays the sound its instrument's registry entry names, through the new optional `WorldActions.instrumentSound`, instead of a sound id built from the instrument's name.
