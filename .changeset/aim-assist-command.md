---
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
'@jsprismarine/client': patch
'@jsprismarine/errors': patch
'@jsprismarine/bedrock-data': patch
---

Bedrock's `/aimassist` sets and clears a player's camera aim assist, with the checks, their order and the messages of the pinned Bedrock Dedicated Servers. The server now applies a client's `ClientCameraAimAssistPacket` in the input step, so `ClientCameraAimAssistHandler.handle` takes an `InputContext`: its `Allow aim assist` flag decides whether `/aimassist set` reaches the player, and a report with the clear action is answered with the player's settings or a clear. `/aimassist` and a script's `PlayerAimAssist` share one state for each player, so `/aimassist clear` removes what a script set and `settings` reads what the command applied. `PlayerAimAssist.set` now defaults `distance` to 8.5. `ServerCommandHost` gains `aimAssistPreset` and `setAimAssist`, and `ScriptEntitySystems` gains `aimAssistSettings`. A new `aim-assist` exchange and console probes check the command and the reports at every pinned protocol.
