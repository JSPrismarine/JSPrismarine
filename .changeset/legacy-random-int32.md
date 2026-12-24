---
'@jsprismarine/worldgen': patch
---

`LegacyRandomSource` advances its 48-bit state in 32-bit integers instead of doubles. Its streams and saved states are unchanged.
