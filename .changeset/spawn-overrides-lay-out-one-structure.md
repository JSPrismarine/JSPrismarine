---
'@jsprismarine/prismarine': patch
---

A mob that only spawns inside a structure, such as a guardian, has its spawn position checked against that structure alone. Around a chunk loaded from disk, the first such check used to lay out every village, trial chamber and ruin within eight chunks on the server thread and keep their templates in memory.
