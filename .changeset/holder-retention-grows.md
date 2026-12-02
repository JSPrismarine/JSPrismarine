---
'@jsprismarine/prismarine': patch
---

World generation keeps the half-built chunks around several players' views long enough to use them. The generator retained 512 chunk holders, which one player's view at view distance 10 fills. With several players exploring apart, each view's frontier evicted the others', and those chunks' terrain and feature passes ran again. The limit now grows by one each time an evicted holder is asked for again, up to 2,048, so a server pays for the frontiers its players keep open. In the server benchmark's three-player terrain scenario, terrain tasks per delivered chunk fell by 42% and feature passes by 31% while the players walked.
