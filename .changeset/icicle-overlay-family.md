---
'@jsprismarine/blocks': patch
---

The vanilla overlay's `icicle.block.json` names `jsprismarine:dripstone` as its behavior, matching `behaviorFor('minecraft:icicle')`. It still named `jsprismarine:plain_block`, so a server reading the shipped pack ran no speleothem behavior for the icicle.
