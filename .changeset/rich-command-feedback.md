---
'@jsprismarine/commands': minor
'@jsprismarine/prismarine': patch
---

Breaks: `@jsprismarine/commands` command-source feedback and error callbacks now receive `TextComponent` values.
Carry rich text components through command feedback and chat delivery so presenters can render clicks and hovers.
