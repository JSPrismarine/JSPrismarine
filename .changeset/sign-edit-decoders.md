---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/block-behaviors': patch
---

Read Java's `Update Sign` as the `editSign` intent, and decode Bedrock's `BlockActorData` into it instead of handling it. The intent's faces are optional, and `editSignText` keeps the text of a face left out, since a Java client sends only the face it edited.
