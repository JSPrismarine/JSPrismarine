import { f32 } from '../math';

/**
 * A density value for each block of a chunk's columns between two heights, such as what the
 * structures near the chunk add to its terrain. A block of those columns outside the heights has
 * the value 0.
 */
export class DensityVolume {
    /** The values at `((x - minX) * sizeXz + (z - minZ)) * sizeY + (y - minY)`, 0 until written. */
    public readonly values: Float32Array;

    public constructor(
        /** The lowest block x of the columns. */
        public readonly minX: number,
        /** The lowest block y the values cover. */
        public readonly minY: number,
        /** The lowest block z of the columns. */
        public readonly minZ: number,
        /** How many columns there are across x, and across z. */
        public readonly sizeXz: number,
        /** How many blocks of each column the values cover, which may be none. */
        public readonly sizeY: number
    ) {
        this.values = new Float32Array(sizeXz * sizeXz * sizeY);
    }

    /** Whether each block of a box of these columns has the value 0. The bounds are inclusive. */
    public isZeroIn(
        firstX: number,
        lastX: number,
        firstY: number,
        lastY: number,
        firstZ: number,
        lastZ: number
    ): boolean {
        const values = this.values;
        const from = Math.max(firstY, this.minY) - this.minY;
        const to = Math.min(lastY, this.minY + this.sizeY - 1) - this.minY;
        for (let x = firstX; x <= lastX; x++) {
            for (let z = firstZ; z <= lastZ; z++) {
                const column = ((x - this.minX) * this.sizeXz + (z - this.minZ)) * this.sizeY;
                for (let row = from; row <= to; row++) if (values[column + row] !== 0) return false;
            }
        }
        return true;
    }

    /**
     * Adds this volume to a cell of densities, each sum rounded to float as Java's `add` rounds it.
     *
     * @param densities - The cell's densities from `at`, laid out x-major, then z, then y.
     * @param x0 - The cell's lowest block x; `y0` and `z0` are its lowest y and z.
     * @param xz - The cell's side across x and z, and `y` its height, in blocks.
     */
    public addTo(densities: Float64Array, at: number, x0: number, y0: number, z0: number, xz: number, y: number): void {
        const values = this.values;
        const from = Math.max(y0, this.minY);
        const to = Math.min(y0 + y, this.minY + this.sizeY);
        for (let localX = 0; localX < xz; localX++) {
            for (let localZ = 0; localZ < xz; localZ++) {
                const column = ((x0 + localX - this.minX) * this.sizeXz + (z0 + localZ - this.minZ)) * this.sizeY;
                const source = column - this.minY;
                const target = at + (localX * xz + localZ) * y - y0;
                for (let blockY = from; blockY < to; blockY++) {
                    densities[target + blockY] = f32(densities[target + blockY]! + values[source + blockY]!);
                }
            }
        }
    }
}
