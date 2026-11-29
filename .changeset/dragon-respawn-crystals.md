---
'@jsprismarine/prismarine': patch
---

Four end crystals on the exit podium's rim summon the dragon again. The fight looked for each crystal a block higher than a crystal placed on the rim stands, so no arrangement started the respawn. It now takes a crystal whose box overlaps each of the four cells two blocks out from the portal's center and one up, as Java's `EnderDragonFight.tryRespawn` does.

The dragon heals from the nearest crystal within 32 blocks of it, and breaking that crystal deals the dragon 10 damage to the head, which it takes in full, as Java's `EnderDragon.onCrystalDestroyed` does. Before, breaking a crystal never hurt the dragon. A damage source can name the `head` part through the new optional `DamageSourceFacts.part`.
