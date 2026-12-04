---
'@jsprismarine/bedrock-data': patch
---

`javaBedrockPair` and `javaBedrockPairs` pair the default Java release with the `bedrockProtocol` its `sources.json` entry names, when it names one, in place of `bds.defaultProtocolVersion`. A Java release promoted before the Bedrock default reaches its game drop keeps the Bedrock protocol it was paired with as the preview.
