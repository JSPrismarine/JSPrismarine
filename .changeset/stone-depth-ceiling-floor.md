---
'@jsprismarine/worldgen': patch
'@jsprismarine/native-worldgen': patch
---

Stop counting the world's floor as an opening under a 26.4 `stone_depth` ceiling. 26.3's surface pass looked one block below the world, where it found air, so a `surface_type: ceiling` condition held near the floor. 26.4's terrain pass stops at the lowest block. The surface pass, in TypeScript and in the native library, follows 26.4 where the settings' `materialRulePlacesSolid` is set. `NativeWorldgen.createSurface` takes `floorIsOpening`, which defaults to 26.3's behavior. The native library's interface version is 2, so a build made before this change is refused and worldgen falls back to TypeScript until the matching build is installed.
