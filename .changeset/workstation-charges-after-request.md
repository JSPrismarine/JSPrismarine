---
'@jsprismarine/prismarine': patch
---

A Bedrock client's enchanting table, anvil and grindstone take effect only once the whole `ItemStackRequest` passes. A request refused after its enchant, anvil or grindstone step no longer spends levels, rerolls the enchantment seed or drops experience orbs while the item goes back. A Bedrock enchanting row now costs lapis as on Java: one to three by the row, taken from the lapis slot or spent by the request's `CRAFTING_CONSUME_INPUT` steps, and a row the lapis does not cover is refused. A player with infinite materials spends none.
