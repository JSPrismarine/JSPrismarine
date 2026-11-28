---
'@jsprismarine/prismarine': patch
---

Offer Java clients only the converted packs that change what they show: an addon's pack when it retextures something of Java's, draws a font or holds a texture a custom item or block draws, and the content pack, which now also carries every addon's translations, when it holds anything. A left-out pack stays converted in the cache, so the next start does not convert it again.
