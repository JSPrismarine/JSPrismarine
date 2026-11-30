---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/prismarine': patch
---

Blow up a bed or a charged respawn anchor where it cannot work as Java does. A bed is used where the dimension type's `bed_works` is off, and an anchor where `respawn_anchor_works` is off. Both halves of the bed go without dropping, and the blast is power 5 and sets fire. Before, the bed family dropped the bed and primed a power 4 TNT by dimension name, and anchors did nothing. `explode` takes a new `fire` option, and `bedOtherHalfOf` finds a bed's other half.
