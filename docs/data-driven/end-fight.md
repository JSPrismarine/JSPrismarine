---
title: The End dragon fight
group: Documents
category: Guides
---

# The End dragon fight

The End fight is managed by each End world's `DragonFight` service. When a player enters the
arena around (0, 128, 0), the service checks for the exit podium, creates it if needed, and spawns
the dragon if the world has not recorded a kill. The End's generated spike pillars and crystals
are part of the arena, and the server sends a boss bar while the player is nearby.

When the dragon dies, the server opens the podium's portal, places an end gateway, and drops the
dragon egg on the world's first kill. It drops its experience as orbs for the players nearby to
collect, and hides the boss bar.
Entering the exit portal starts credits on a player's first exit from that save. The transfer to
the player's respawn point waits for the client to finish or skip the credits. Later exits skip the
credits screen.

## How the dragon flies

The dragon follows Java's phase rules. It circles the fountain along rings of path nodes, and
between laps it may turn to strafe a nearby player with a dragon fireball or come in to land on
the exit portal. Breaking an end crystal while it circles sends it after the player who broke the
crystal. On the portal it turns toward a nearby player, roars, and breathes a cloud of dragon
breath that hurts anyone standing in it. It takes off again after several breaths, after enough
damage while perched, or when no player comes near the portal. In that last case it dives at the
nearest player in the arena, if there is one. The dragon saves its current phase, so a reload resumes the same part of the fight.

The dragon heals one point every ten ticks from the nearest end crystal within 32 blocks of it.
Breaking the crystal that is healing it deals the dragon 10 damage to the head, which the
dragon takes in full, where a blow to its body is cut to a quarter.

## Respawning the dragon

Place four end crystals on obsidian or bedrock at the four cardinal positions, three blocks from
the exit portal's center. The block above each base must be air, and the crystal's spawn volume
must be clear of entities. A valid arrangement starts the saved respawn sequence: the crystals
beam toward the center, each of the ten pillars resets over 40 ticks, and the dragon is summoned
after the final 100-tick phase. The full sequence takes 601 game ticks. A pillar reset clears
the space around the pillar's top, explodes there, and rebuilds the pillar and its crystal, as
Java's does. The rebuild also clears the pillar's square above the main island's usual surface
height, so a block built there beside the pillar goes, but the island's ground stays. The dragon
growls on the ticks Java's sequence does, while the pillars wait to move and while the dragon is
summoned, and players within Java's level event range of the arena's center hear it. Destroying a
driving crystal aborts the sequence and restores the active exit podium. A reload resumes only
while all four saved crystals are present.

Each kill places one of the twenty gateways that ring the main island. Stepping into one sends you
to an outer island, which the first trip finds or builds along with a gateway back; see
[dimensions.md](dimensions.md#end-gateways).

## Light in the End and Nether

Gameplay rules read a dimension-aware `blocks.light` value: the maximum of block light,
dimension-scaled sky light, and ambient light. Vanilla End ambient light gives a minimum value of
3; Nether ambient light gives a minimum of 1. This fixes server-side light checks for behaviors
such as spawning and growth. Bedrock packets do not carry light arrays, so this does not change the
client's rendered brightness.

See [dimensions.md](dimensions.md) for portal travel and dimension configuration, and
[engine-systems.md](engine-systems.md#light) for the light engine.
