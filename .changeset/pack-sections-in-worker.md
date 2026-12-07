---
'@jsprismarine/prismarine': patch
---

A generated chunk's sections arrive from the generation worker already packed, persistent words and network form alike, so the server thread wraps them instead of copying, scanning and packing each one, and the first client sent the chunk serializes it without packing it again. The bytes written to disk and sent to clients are unchanged.
