# Java 26.4 to 26.4.1-rc-4 data delta

## version.json

| Key | 26.4 | 26.4.1-rc-4 |
| --- | --- | --- |
| dataPackFormat | [129,0] | [129,0] |
| dataVersion | 5136 | 5140 |
| javaVersion | 25 | 25 |
| release | 26.4 | 26.4.1-rc-4 |

## Directories under data/minecraft/

### Added

None.

### Removed

None.

### Renamed

None.

## Registries

### Added

None.

### Removed

None.

## Registry entries

None.

## JSON keys per registry directory

None.

## Blocks

### New

None.

### Removed

None.

### State count changed

None.

## Items

### New

None.

### Removed

None.

## Entity types

### New

None.

### Removed

None.

## Transcriptions to re-read

Written by `pnpm run bringup:java --java 26.4.1-rc-4`, which fingerprints every member a
`@javaSource` tag names in the 26.4 and 26.4.1-rc-4 jars.

| Tagged members | Changed | Gone or moved | Unchanged |
| -------------- | ------- | ------------- | --------- |
| 1690 | 1 | 0 | 1689 |

Read each change against the code that tags it, fix the copy where Java changed, and
restamp with `java:sources --update --java 26.4.1-rc-4 --reviewed <spelling>`. The
`java.transcriptions` parity family reports the unread ones as deferred until 26.4.1-rc-4 is the
default.

### Changed

#### `ServerboundSetGameRulePacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:2547`.

```diff
  inlined net/minecraft/network/protocol/game/ServerboundSetGameRulePacket.<clinit>()V
    getstatic net/minecraft/network/protocol/game/ServerboundSetGameRulePacket$Entry.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.list ()Lnet/minecraft/network/codec/StreamCodec$CodecOperation;
+   sipush 256
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.list (I)Lnet/minecraft/network/codec/StreamCodec$CodecOperation;
    invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ServerboundSetGameRulePacket.entries()Ljava/util/List;, methodType (Lnet/minecraft/network/protocol/game/ServerboundSetGameRulePacket;)Ljava/util/List;]
```

### Removed or renamed

None.

### Changed callees

Advisory. Methods of other classes that tagged members call, that no tag names, and whose
bytecode changed in 26.4.1-rc-4. Read each one and tag it, or note why it does not matter to the copy.

None.
