---
'@jsprismarine/prismarine': patch
---

Java Edition players see leads: a mob's lead goes out as `Link Entities` when its holder changes or the lead is cut, and to a player who starts seeing a led mob. `/teleport ... facing` turns a Java player with `Look At`, toward the point or the entity it faces. `SessionPresenter` gains `showLookAt`, and `ShownEntityState` gains `leashHolder`.
