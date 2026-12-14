---
'@jsprismarine/server': patch
---

A single executable now unpacks its data again when an older build unpacked the same bundle, so it deletes the files that build left behind. Before, an upgrade that kept the same data skipped the unpack, and a server upgraded from a build older than the stale-file cleanup still defined `minecraft:disc_press` and logged a content palette mismatch at startup.
