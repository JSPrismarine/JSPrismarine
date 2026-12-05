---
'@jsprismarine/client': patch
---

`JavaClient` now keeps the dialog a server shows. `getDialog()` returns it, `pressDialogButton()` presses one of its buttons with the values the player set its inputs to, and `escapeDialog()` closes it with Escape, each sending the `Custom Click Action` a vanilla client sends.
