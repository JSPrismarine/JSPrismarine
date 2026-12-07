---
'@jsprismarine/protocol': patch
---

`NetworkStructure` takes the stream type its subclass reads and writes as a type parameter, `NetworkStructure<S extends BinaryStream = NetworkBinaryStream>`. The fourteen structures that only use fixed-width fields, such as `SubChunkPos`, `PrimitiveShapeData`, `CameraPreset` and `UUID`, extend `NetworkStructure<BinaryStream>`, so their methods match the base signature instead of widening it. The static `deserialize` takes the stream the class's own `deserialize` reads: `SubChunkPos.deserialize` accepts a plain `BinaryStream`, and `Vec3.deserialize` still requires a `NetworkBinaryStream`.
