---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

`/ride <target> mount <vehicle>` and `/ride <target> dismount` work. The server registers the command again, and it refuses with Java's messages, in Java's order: a target that already rides, a player as the vehicle, a vehicle that is the target or rides on it, and a vehicle in another dimension. `EntityCommandHost` gains `vehicleOf`, which the command reads to find what a target rides.
