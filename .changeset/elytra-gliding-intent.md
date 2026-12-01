---
'@jsprismarine/prismarine': patch
---

Track elytra gliding on the server. A Bedrock client's start and stop of a glide and a Java client's start decode into one `setGliding` intent, which starts a glide only where Java's `Player.tryToStartFallFlying` would: in the air, out of water and lava, riding nothing, without Levitation, and wearing a glider that its next damage would not break. The server ends the glide once the player is on the ground, riding, levitating or without a glider that holds, as Java's `LivingEntity.updateFallFlying` does; water and lava stop only the start of a glide. A client whose start the server refuses is sent its own state again, so it stops gliding. Other players of both editions see the player glide.
