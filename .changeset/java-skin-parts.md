---
'@jsprismarine/prismarine': minor
---

Java clients draw every player's cape and outer skin layers. The server now tells a Java client which parts of each player's skin to show: a Java player's own client settings, which the server keeps current as the player changes them, or every part for a Bedrock player. Before, a Java client drew no cape, jacket, sleeves, trouser legs or hat on anyone, its own player included.

`SessionPresenter.showSkinParts` is required, and `JavaPlayers` gains `showSkinParts`. `JavaPlayers.join` takes the client's skin parts after its locale.
