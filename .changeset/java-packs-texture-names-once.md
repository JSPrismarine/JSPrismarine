---
'@jsprismarine/java-packs': patch
---

Read each pack's `item_texture.json` and `terrain_texture.json` once per conversion. The custom content conversion used to parse the file again for every material of every custom block state, which stalled a server's ticks for seconds after an addon with many block states was installed.
