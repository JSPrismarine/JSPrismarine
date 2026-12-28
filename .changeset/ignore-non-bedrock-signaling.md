---
'@jsprismarine/nethernet': patch
'@jsprismarine/prismarine': patch
---

Stop warning about NetherNet signaling requests that are not from Bedrock clients - web crawlers, browsers opening TLS, and the like - which are answered but otherwise ignored. They no longer produce a WARN log by default.

Enable `log-non-bedrock-signaling` in `config.json` to log these discarded requests again. The `HttpSignaling` library option `logNonBedrock` does the same for standalone consumers of `@jsprismarine/nethernet`, defaulting to off.
