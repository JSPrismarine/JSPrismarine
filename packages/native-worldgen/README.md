# @jsprismarine/native-worldgen

[![License: MIT OR MPL-2.0](https://img.shields.io/badge/license-MIT%20OR%20MPL--2.0-blue)](https://github.com/JSPrismarine/JSPrismarine#readme)
[![Join the Discord Server](https://img.shields.io/discord/704967868885762108?color=%237289DA&label=Discord)](https://discord.gg/kZZCDyCBbW)
[![npm](https://img.shields.io/npm/dt/@jsprismarine/native-worldgen)](https://www.npmjs.com/package/@jsprismarine/native-worldgen)

Terrain generation's hot loops in C, loaded through `node:ffi` and `bun:ffi`, with the same bits as `@jsprismarine/worldgen`.

Terrain generation spends most of its remaining time in noise. This package runs those loops in
C, called through `node:ffi` under Node.js and `bun:ffi` under Bun, and gives the same bits as
[`@jsprismarine/worldgen`](../worldgen/README.md)'s TypeScript. Each `f32()` there is one `float`
operation in the C, every other step is a `double`, and the library is compiled with
`-ffp-contract=off` so no multiply and add fuse into one rounding. The
[native noise spike](../../docs/research/spikes/native-noise/README.md) found no mismatch in 1.2
million samples of six vanilla noises.

## Using it

```ts
import { NativeWorldgen } from '@jsprismarine/native-worldgen';

const native = NativeWorldgen.load();
const stack = native.createStack(layers); // each layer: permutation, offsets, frequency, amplitude, smearY
const value = stack.get3(x, y, z); // NoiseStack.get3's value, bit for bit
stack.fill(positions, values); // a buffer of positions in one call
stack.destroy();
```

`native.createProgram(program)` registers a density function tree that `@jsprismarine/worldgen` has
laid out as records, and `eval(x, y, z)` runs it one position at a time with the same bits as the
worldgen package's closures. Before it samples `old_blended_noise` for a `range_choice` or a
`clamp`, it bounds the input from the column values and the noise's amplitudes, and it takes no
sample where the bounds already decide the answer.

`native.createClimate(tree)` registers a biome climate search tree as the worldgen package flattens
it, and `find(candidate, ...target)` returns the nearest leaf.

`native.createCellProgram(records)` registers the records `@jsprismarine/worldgen`'s `CellProgram`
lays a density tree out as, and `fill(corners, out)` fills a whole interpolation cell from its
`interpolated` cells' corners with the same bits as the TypeScript interpreter.

`native.createTerrain(source)` registers a dimension's terrain: the cell program of its final density,
the density program of each input that program interpolates, and the six programs and the positional
seed of its noise aquifer. `fill(minX, minZ, minY, height, beard)` fills one chunk in one call with
the blocks, column tops and fluid ticks `@jsprismarine/worldgen`'s `ChunkSampler` walks through, in
the walk's order. It works out what a cell's density can be from the cell's corners, and fills the
density in only where that leaves the cell undecided or the aquifer asks for it.

`native.createSurface(source)` registers a material rule program laid out for the surface pass,
and `chunk(...)` runs it over a chunk in the chunk's own array of block slots, with the same blocks
as `@jsprismarine/worldgen`'s `MaterialRuleInterpreter`. It hands back the blocks that reach a
condition it does not answer and those whose new state the chunk has to write itself.

`native.walkTunnel(start, sines, rounds)` walks one tunnel of a cave and the branches it splits into,
and returns the ellipsoids each opens, the same ones `@jsprismarine/worldgen`'s own walk records.

`native.biomeJitter(seedHi, seedLo, x, y, z)` returns the jitter bits Java's `BiomeManager` draws
for one biome lattice point, packed into one number.

`NativeWorldgen.load()` throws a `NativeLibraryError` when there is no build for the machine.
The library is optional: a caller keeps its TypeScript noise wherever `load()` throws.

## Installing it

The package carries no library. Its install script downloads the build for the machine from the
GitHub release `native/manifest.json` names and checks its SHA-256, as
[`@jsprismarine/native-library`](../native-library/README.md) describes. In a checkout,
`pnpm --filter @jsprismarine/native-worldgen run build:native` builds it with the system's C
compiler, which has to be Clang or GCC 12 or later (`CC` names another).

<!-- fact:nativeWorldgen.environment.table -->
| Variable                              | What it does                                                     |
| ------------------------------------- | ---------------------------------------------------------------- |
| `JSP_NATIVE_WORLDGEN_LIBRARY`         | Loads this file instead of the installed build, checked as well. |
| `JSP_NATIVE_WORLDGEN_SKIP_DOWNLOAD=1` | The install script downloads nothing.                            |
| `JSP_NATIVE_WORLDGEN_BASE_URL`        | Downloads from another host, or reads from a directory.          |
<!-- /fact -->

[The error reference](../../docs/errors/native-worldgen.md) lists what it throws.
