---
'@jsprismarine/server': patch
---

A single executable now deletes the overlay files an older build unpacked and this build no longer ships. Before, upgrading left them in place, so a block a newer release dropped, such as `minecraft:disc_press`, stayed in the content and the server logged a content palette mismatch at startup.
