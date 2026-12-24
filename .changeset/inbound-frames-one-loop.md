---
'@jsprismarine/prismarine': patch
---

Route the packets of an inbound frame in one loop that waits only for a handler that runs at once.
An input that arrives in a frame of its own creates 17 promises until it is applied instead of 49.
