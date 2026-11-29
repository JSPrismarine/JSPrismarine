---
'@jsprismarine/prismarine': minor
---

Trade with villagers and wandering traders from a Java client. The trader's screen opens under its Java title with its offers, at the prices the player pays now, and the trader's level and experience. Picking an offer moves its payment in from the inventory, and taking the result trades, as Bedrock's request does.

Breaking: `SessionPresenter.openTrade` takes the player's inventory after the window, and `TradeSource` gains a required `experience`, so a presenter or a trade source written outside this package has to add them to type-check.
