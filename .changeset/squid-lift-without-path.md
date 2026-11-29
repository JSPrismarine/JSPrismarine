---
'@jsprismarine/entity-goals': patch
---

A squid resting on the sea floor no longer searches for a path on every tick. `minecraft:behavior.squid_move_away_from_ground` asked the navigator for a path four blocks straight up, which almost never resolved through open water, so the goal stopped at once and started again the next tick. It now steers the squid up directly, as Java's squid swims without a path finder, and holds the move for 20 ticks.
