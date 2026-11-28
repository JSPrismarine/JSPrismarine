---
'@jsprismarine/prismarine': patch
---

Lend Java clients one borrowed block state per look of a custom block rather than per state, so the states that look the same share one, and lend a block none when its looks do not all fit, rather than drawing some of its states and showing the rest as stone. `java-content.json` moves to version 2, keyed by look; the upgrade drops the version 1 block entries, and the next start lends the looks again.
