---
'@jsprismarine/prismarine': patch
'@jsprismarine/chunkgen': patch
---

With a generation host, a feature task now sends each laid-out structure start that has pieces once and names it by key after that, as it already did for terrain tiles. A village or mineshaft used to go to the host again with every chunk it reached. In a session with eight players exploring, the server's main thread walked 81% fewer values per feature task before handing it to the host. `HostedGenerationPool.reusableSentFor(field)` reports how many of one input field's reusable parts went to the host by value and how many by key alone.
