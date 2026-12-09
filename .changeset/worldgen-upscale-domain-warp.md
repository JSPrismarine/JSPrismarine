---
'@jsprismarine/worldgen': patch
'@jsprismarine/errors': patch
---

`@jsprismarine/worldgen` reads and samples 26.4's `domain_warp` density function and every `upscale` mode, `nearest_neighbor`, `interpolate_linear`, `interpolate_cosine`, `interpolate_cubic` and `b_spline_cubic`, with a separate `cell_size` per axis, at data pack format 128 and later. Each block's value has the bits Java's `sampleValue` returns. The vanilla shape, linear on every axis with equal x and z cells, still becomes an `interpolated` node. `@jsprismarine/errors` replaces `UnsupportedUpscaleMode`, `UnevenUpscaleCells` and `NonPositiveUpscaleCell` with `UpscaleCellSizeOutOfRange`, for a `cell_size` outside 1 to 64, and adds `DomainWarpWithoutOffset`, for a `domain_warp` whose three offsets are all zero.
