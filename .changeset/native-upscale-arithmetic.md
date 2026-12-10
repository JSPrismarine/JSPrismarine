---
'@jsprismarine/worldgen': patch
'@jsprismarine/native-worldgen': patch
---

Run Java 26.4's `upscale` arithmetic in the native library. The C cell fill and the per-block point program now weigh an `upscale` cell's samples as `(1 - a) * s0 + a * s1`, x before z, and step y as `v0 + step * y`, the same bits as the TypeScript. So 26.4's `final_density` cells, the router trees that reach an `upscale` node, and the overworld's surface pass with its copper and iron veins run natively again, as 26.3's do. A cell program record's third word and a point program `interpolated` record's fifth word select the arithmetic. The native library's interface version is 3, so an older build is refused and worldgen falls back to TypeScript until the matching build is installed.
