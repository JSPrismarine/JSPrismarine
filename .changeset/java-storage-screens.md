---
'@jsprismarine/prismarine': minor
'@jsprismarine/protocol': patch
---

A Java player opens a chest, a barrel, an ender chest, a shulker box, a hopper, a dispenser or a dropper and sees what it holds above their own inventory, and the server closes the window when they do. A click in a window moves nothing yet: the server answers it with the window as it holds it, so the client puts back what it predicted. `SessionPresenter.openContainer` takes the player's inventory as a third argument. `@jsprismarine/protocol` defines Java's `Open Screen`, `Close Container` in both directions, `Click Container` and `Set Cursor Item`, and generates the `MENUS` registry.
