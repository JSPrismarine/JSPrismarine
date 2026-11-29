---
'@jsprismarine/prismarine': minor
---

A Bedrock client's loading screen report decodes into the new `openLoadingScreen` and `closeLoadingScreen` intents, which carry the screen's id. Their handlers release a world change's arrival columns and finish the change, as `ServerboundLoadingScreenHandler` did, and a plugin can register an intent handler of either kind. The join screen, which carries no id, is logged and decodes into nothing.
