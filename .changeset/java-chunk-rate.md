---
'@jsprismarine/prismarine': patch
---

A Java Edition client is sent its chunks at the rate it asks for after each batch, as vanilla paces them: nine chunks a tick to start, one batch out until it answers, then up to ten batches ahead at the rate it reports. A slow client is no longer flooded, and a fast one asks for more. `ChunkRecipient` takes optional `admits` and `paceTick` members for a client that paces its own chunks.
