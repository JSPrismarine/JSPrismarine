---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
---

A player sees every boss bar the scripts show them at once. `bossBars.show` in `@jsprismarine/server` used to bind every bar to the player's own entity, so a Bedrock client showed only the newest, and the TPS bar addon's `/tpsbar`, `/rambar` and `/compass` replaced each other on screen. Each script bar is now a bar of its own. A Java client keys it by UUID, and the Bedrock presenter binds it to a client-only actor: an invisible actor that only that client is shown, which the presenter keeps beside the player and shows again after a change of dimension. The scripting API is unchanged.

- `BossBar`'s `actorUniqueId` option is optional; a bar without one belongs to no entity. `BossBar.id` is public.
- `BossBar.answerQuery` takes the bar's id instead of an actor id, and the `queryBossBar` intent carries `bar` instead of `actor`. The Bedrock decoder looks the actor up in the new `DecodeView.bossBarShownFor`.
- `SessionPresenter` gains `showOwnPosition`, which the session calls whenever the player's position changes.
