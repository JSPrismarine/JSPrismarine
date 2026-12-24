---
'@jsprismarine/worldgen': patch
'@jsprismarine/prismarine': patch
---

Terrain next to structures generates for less CPU and comes out the same. The beardifier adds each structure piece's and junction's contributions up over the whole chunk once, from a table for each kind of piece, where every block used to ask every piece near its column. `SampleContext.beardifierVolume` holds the result as the new `DensityVolume` and replaces `SampleContext.beardifierReaches`. The terrain walk adds the volume to the cells a structure reaches, runs the native aquifer there, and again skips the cells above and below every piece's reach that hold only air or water. Around a plains village, 34,224 of the 45,519 cells the walk filled called the beardifier for each block; now it fills 25,344, none with such a call.
