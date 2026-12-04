---
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
'@jsprismarine/item-behaviors': patch
---

Java Edition clients hear sounds that follow an entity, and `/playsound` and `/stopsound`. A goat horn and a trident's riptide play from the player, so a Java client that holds the player hears the sound move with it. `/playsound`, `/stopsound` and the scripts' `stopSound` now reach Java clients, which they skipped before. An item behavior's `play-sound` action can name the entity its sound `follows` and the player whose client plays it itself (`madeBy`). The protocol package defines `Stop Sound`.
