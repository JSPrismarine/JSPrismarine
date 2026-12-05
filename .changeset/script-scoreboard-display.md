---
'@jsprismarine/prismarine': patch
---

A behavior pack script's scoreboard changes now reach the players of its level, as `/scoreboard`'s do: `setObjectiveAtDisplaySlot`, `clearObjectiveAtDisplaySlot`, `setScore`, `addScore`, `removeParticipant` and `removeObjective` update the sidebar, the player list and the below-name slot. A slot now keys each line by its participant, so a player a script scored and a fake player with the same name show as two lines instead of overwriting each other.
