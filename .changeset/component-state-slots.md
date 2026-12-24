---
'@jsprismarine/entities': patch
---

`ComponentStates` keeps a component's declaration, its state and whether that state passed the declaration's guard in one slot. A state is frozen when it is written, so its guard runs once per write rather than on every read, and a write freezes only the parts it did not take over from the state before.
