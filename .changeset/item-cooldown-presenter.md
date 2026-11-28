---
'@jsprismarine/prismarine': minor
'@jsprismarine/protocol': patch
---

A Java client is shown an item cooldown, such as a shield's after an axe disables it, with `Set Cooldown`. `SessionPresenter` gains `showItemCooldown`, which Bedrock's presenter answers with `PlayerStartItemCooldown`, and the shield and the script API's `startItemCooldown` send through it. `@jsprismarine/protocol` defines Java's `Cooldown` packet.
