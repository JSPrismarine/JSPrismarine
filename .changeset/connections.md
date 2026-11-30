---
'@jsprismarine/blocks': patch
'@jsprismarine/block-behaviors': patch
---

Connect glass panes and copper bars to their neighbors. Panes now take the pane family instead of glass, and copper bars take the bars' pane rule. A wall drops its post on a straight run whose sides are tall, as Java's `WallBlock.shouldRaisePost` does. A side under another wall is tall only where that wall has an arm. A fence gate placed beside power opens. Concrete powder placed into water, or where seagrass stands, hardens at once.
