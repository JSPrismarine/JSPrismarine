---
'@jsprismarine/prismarine': patch
---

Honor the `show_advancement_messages` game rule. A world now carries it, on by default, so `/gamerule show_advancement_messages false` turns the chat line off when somebody completes an advancement; the toast and the rewards are unchanged. Bedrock has no such rule, so a Bedrock client is never told of it.
