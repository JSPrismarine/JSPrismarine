---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': patch
---

`firstLightOfColumns`, a new export of `@jsprismarine/lighting/firstLight`, lights one chunk from flat arrays: a number for each block and a table of what each number does to light. It gives the light `firstLightOf` gives, without a view call for each block or an object for each queued cell. The generation workers light the chunks they finish with it.
