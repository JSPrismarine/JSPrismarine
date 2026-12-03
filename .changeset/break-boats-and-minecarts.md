---
'@jsprismarine/prismarine': patch
---

Players break boats, rafts and minecarts again. A punch at a vehicle was refused because the vehicle has no health; it now lands, as Java's `VehicleEntity` is attackable. Every minecart breaks as a boat does, after five quick punches or one from a creative player, and drops its own item and what its container held.
