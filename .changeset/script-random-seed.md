---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
---

Behavior pack scripts' `Math.random` no longer repeats the same numbers on every start and `/reload`. Each load now draws its seed from the server's source of chance, which a replay restores, so a replay still draws the same numbers. The new optional `script-random-seed` setting fixes the seed for a server that must repeat itself: a seed written as a world's `seed` is, or `world` for each level's own seed. A `worlds.<name>` entry can set its own `script-random-seed`, which wins over the server-wide one. `WorldScripts` takes `randomSeed`, a function it calls each time the packs load, in place of `seed`.
