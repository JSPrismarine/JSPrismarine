---
'@jsprismarine/prismarine': minor
---

Open a Bedrock client's trade screen as the pinned Bedrock Dedicated Servers do: `UpdateTrade` and then the window's two payment slots and its result, with no `ContainerOpen` and none of the player's own windows, and send the offers once rather than again in the tick the screen opened. `SessionPresenter` gains `openTrade`, and `openContainer` opens only a block's screen.
