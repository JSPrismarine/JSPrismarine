---
'@jsprismarine/prismarine': patch
'@jsprismarine/script-host': patch
---

A protocol 2259 client is sent a data-driven screen's variables in the order protocol 2259's pinned Bedrock Dedicated Server sends them: within a control a list first, then the control's kind, its other fields and `visible`, an image's tooltip and click after that, and a message box's `is_horizontal` before `is_vertical` and each button's tooltip before its click.
