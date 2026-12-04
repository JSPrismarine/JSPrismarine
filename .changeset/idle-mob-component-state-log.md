---
'@jsprismarine/prismarine': patch
---

Ticking mobs costs less: the change log now keeps a component's frozen state as it is instead of copying it twice on every write. A mob's ambient sound countdown, and a chicken's egg and flapping timers, change every tick, so this ran for nearly every mob on every tick.
