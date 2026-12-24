---
'@jsprismarine/prismarine': patch
---

The light step follows which chunks enter and leave the area around the players. It used to list and sort every loaded chunk of that area each time one chunk loaded or a player crossed a chunk border. `WorldSystemsView.takeLightRingChange` reports what changed and replaces `lightChunks`.
