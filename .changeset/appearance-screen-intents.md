---
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

The last player inputs the server acted on outside intents now go through them. A Bedrock skin change decodes into `changeSkin`, which `SessionPresenter.showSkin` shows to the other players. A Java client's language and skin parts decode into `setLocale` and `setSkinParts`. A Bedrock data-driven screen's writes and closes decode into `writeScreenData` and `closeScreen`. `PlayerSkinHandler`, `ServerboundDataStoreHandler` and `ServerboundDataDrivenScreenClosedHandler` are replaced by decoders of the same packets, and `JavaPlayers.showSkinParts` is removed.
