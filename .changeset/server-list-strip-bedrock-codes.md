---
'@jsprismarine/prismarine': patch
---

Strip `§` and `&` formatting codes from the MOTD and the second name sent to Bedrock clients, over RakNet, NetherNet and LAN discovery. Bedrock draws its server list with Ore UI, which does not support color codes. Worse, it does not strip the control codes either, so a MOTD of `&dWelcome` literally rendered as `&dWelcome`. Java Edition clients and query tools still get the colors. An `&` counts as a code only before the lowercase letters and digits that template shorthand reads as one, so `Q&A` stays as written.
