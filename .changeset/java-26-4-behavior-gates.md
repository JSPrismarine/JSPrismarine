---
'@jsprismarine/block-behaviors': patch
'@jsprismarine/entity-goals': patch
---

A server running the Java 26.4 preview runs two more of 26.4's changes. A small mushroom stays on any block whose top face holds a center, in any light, where 26.3 needed the override tag or darkness and solid ground. The ender dragon adds a tenth of its clamped climb to its vertical speed each tick, where 26.3 added a hundredth. A server on 26.3 is unchanged. `SINCE_MUSHROOM_CENTER_SUPPORT` and `SINCE_DRAGON_TENTH_CLIMB` name the data versions, and `VoxelDimension.runsJavaDataVersion` lets a test run a block behavior as either release.
