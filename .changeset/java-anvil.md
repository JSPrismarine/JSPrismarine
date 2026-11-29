---
'@jsprismarine/prismarine': minor
---

Open an anvil for a Java player. Its screen is numbered as vanilla's anvil menu: a click moves stacks into its two inputs, the name typed into its field is kept, and the result is shown with its cost each time an input or the name changes. Taking the result uses the anvil, as Bedrock's request does.

Breaking: `SessionPresenter` gains a required `showAnvilResult(window, result, cost)`, so a presenter written outside this package has to implement it to type-check.
