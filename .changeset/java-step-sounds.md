---
'@jsprismarine/prismarine': patch
---

A Java Edition client hears mobs and other players walk. The server adds up each walker's steps as Java's `Entity.move` does and sends a Java client near it the block's step sound, a carpet's or a thin snow layer's over the block under a player, or a mob's own step, such as a zombie's or a spider's. The walker's own client and Bedrock clients, which play steps themselves, are sent none.
