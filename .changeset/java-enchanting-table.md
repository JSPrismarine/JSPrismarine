---
'@jsprismarine/prismarine': minor
---

Open an enchanting table for a Java player. Its screen is numbered as vanilla's enchantment menu: a click moves an item into the table's item slot and lapis into its lapis slot, the three rows are shown with their costs and hints, and pressing a row enchants the item, spending lapis and levels. A Bedrock player is shown the same rows through the presenter.

Breaking: `SessionPresenter` gains a required `showEnchantOffers(window, offers, seed)`, so a presenter written outside this package has to implement it to type-check. `showEnchantingTable`, `sendEnchantOptions` and `enchantOptionsOf` are gone from `enchantment/enchantingTable`: `refreshEnchantOptions` redraws an open table's rows for both editions.
