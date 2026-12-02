---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

Read Java's `Change Game Mode`, the F3+F4 game mode switcher, as the `changeGameMode` intent Bedrock's game mode dropdown decodes into. A player who may run `/gamemode` gets the picked mode, and anyone else is shown their own mode back.
