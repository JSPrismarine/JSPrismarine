---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

Bundles now open their screen and hold items. The item actor port performs `open-screen` instead of reporting it missing, `PlayerSession` shows a bundle's `minecraft:bundle_contents` as a virtual container, and `BedrockPresenter` announces it with `VirtualContainerOpenPacket` (protocol 2259 and up). The `bundle-holds-items` parity rows now pass.
