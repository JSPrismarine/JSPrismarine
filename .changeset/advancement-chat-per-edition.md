---
'@jsprismarine/prismarine': minor
---

Announce an advancement in each client's own words. A Java client now reads vanilla's line, such as "Steve has made the advancement [Stone Age]", where it showed the untranslated key `chat.type.achievement`. A Bedrock client still reads "Steve has just earned the achievement Stone Age". The announcement goes through the new `SessionPresenter.showAdvancementMade`, so a custom presenter has to implement it, and `AnnouncementRecipient` now names the session's presenter instead of `sendMessage`.
