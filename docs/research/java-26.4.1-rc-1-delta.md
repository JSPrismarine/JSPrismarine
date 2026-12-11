# Java 26.4 to 26.4.1-rc-1 data delta

## version.json

| Key | 26.4 | 26.4.1-rc-1 |
| --- | --- | --- |
| dataPackFormat | [129,0] | [129,0] |
| dataVersion | 5136 | 5137 |
| javaVersion | 25 | 25 |
| release | 26.4 | 26.4.1-rc-1 |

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

Written by `pnpm run bringup:java --java 26.4.1-rc-1`, which fingerprints every member a
`@javaSource` tag names in the 26.4 and 26.4.1-rc-1 jars.

| Tagged members | Changed | Gone or moved | Unchanged |
| -------------- | ------- | ------------- | --------- |
| 1590 | 0 | 0 | 1590 |

Read each change against the code that tags it, fix the copy where Java changed, and
restamp with `java:sources --update --java 26.4.1-rc-1 --reviewed <spelling>`. The
`java.transcriptions` parity family reports the unread ones as deferred until 26.4.1-rc-1 is the
default.

### Changed

None.

### Removed or renamed

None.

### Changed callees

Advisory. Methods of other classes that tagged members call, that no tag names, and whose
bytecode changed in 26.4.1-rc-1. Read each one and tag it, or note why it does not matter to the copy.

None.
