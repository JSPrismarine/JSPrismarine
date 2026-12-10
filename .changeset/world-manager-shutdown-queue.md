---
'@jsprismarine/prismarine': patch
---

`WorldManager.disable()` also closes the levels that a create, attach or load queued before the shutdown registers after it began, so their saves are written and their folders unlocked. A detach still waiting for its players to leave finishes once the shutdown starts instead of waiting for ticks that no longer come. The shutdown closes that level, which stays attached in `levels.json`, and no `levelDetached` event fires for it.
