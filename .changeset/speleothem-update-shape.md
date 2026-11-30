---
'@jsprismarine/block-behaviors': patch
---

Update pointed dripstone and sulfur spikes as Java's `updateShape` does: only a change on the side a segment grows from checks its support, and a stalagmite that lost it breaks a tick later instead of at once.
