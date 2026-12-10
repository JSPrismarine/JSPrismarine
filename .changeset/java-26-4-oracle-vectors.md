---
'@jsprismarine/worldgen': patch
'@jsprismarine/bedrock-data': patch
'@jsprismarine/prismarine': patch
---

The vanilla 26.4 `upscale` density function samples with 26.4's arithmetic, `(1 - a) * s0 + a * s1` per axis, in its per-block value and its cell fill, where it used 26.3's lerp and came out one unit in the last place off at some blocks. 26.3's `interpolated` keeps the lerp. The native library does not have the new arithmetic yet, so a 26.4 tree that reaches the node runs in TypeScript. `@jsprismarine/bedrock-data/sources` exports `javaReleaseUnderTest` and `JAVA_RELEASE_ENV`, the Java release a test run plays. A piston placed at a look exactly between two directions faces the way Java's `Direction.orderedByNearest` picks on 26.4.
