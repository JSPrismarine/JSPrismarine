---
'@jsprismarine/prismarine': patch
---

Behavior pack scripts' `ActionFormData`, `MessageFormData` and `ModalFormData` forms now reach Java Edition players as dialogs, and the player's answer, a close with Escape or the Cancel button, settles `show()` as a Bedrock player's answer does. A form sent while a Java player has a dialog or a container open is canceled with `UserBusy`. Button images, placeholders, tooltips and dividers are not shown, and headers and labels show above a modal form's inputs.
