---
"@jsprismarine/commands": patch
"@jsprismarine/prismarine": patch
---

Script commands' `Enum` parameter completes for Java Edition clients. A Java client completing a script command's enum argument now sees its registered values (`/placeholders <jsp:placeholders_action>` offers `list` and `parse`) instead of a blank placeholder, because the server answers its suggestion request with the registered values just as it does for built-in commands.
