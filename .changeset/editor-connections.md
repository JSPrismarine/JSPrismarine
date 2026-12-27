---
'@jsprismarine/auth': patch
'@jsprismarine/client': patch
'@jsprismarine/minecraft': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/protocol': patch
---

Allow Bedrock Editor clients to connect when `enable-editor` is enabled, detect editor sessions from login client data, and limit editor sessions to operators.

Editor StartGame now matches BDS: `DEFAULT` gamemode, `EDITOR_PROJECT` world type, `MATCH_WORLD_TYPE` editor connection policy, and commands enabled. Editor sessions stay ephemeral (no normal player save/load, no dimension-move save) and start in `DEFAULT` internally with level/XP at zero. Editor movement defaults to flight + noclip (E up / Q down) through permissive abilities, and the editor UI is built from BDS-observed `EditorNetworkPacket` handshake/handshake-response packets.

`EditorNetworkPacket` is decoded to an `editorNetwork` intent and handled by `EditorNetworkIntentHandler`, so editor logic stays protocol-agnostic. The `editorMode` client option sends `IsEditorMode`/`ClientEditorConnectionIntent`/`ClientIsEditorCapable` login flags. `Gametype.DEFAULT` (5) is now a valid gametype value. `getChatManager()` usages resolved through `server.getKernel().get(chatToken)`.
