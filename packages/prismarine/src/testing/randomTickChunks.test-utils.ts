import { RandomTickSections } from '@jsprismarine/engine-systems';

import { RandomTickChunks } from '../world/RandomTickChunks';

/** A chunk a random tick visits, as its x, its z and the lowest y of each section it draws from. */
export type RandomTickRow = readonly [x: number, z: number, ...sections: number[]];

/** Lists chunks for random ticks from rows, without masks, as a view with no chunks of its own does. */
export const randomTickChunksOf = (...rows: readonly RandomTickRow[]): RandomTickChunks => {
    const chunks = new RandomTickChunks();
    for (const [x, z, ...sections] of rows) {
        chunks.add(x, z, RandomTickSections.of(sections.map((y) => ({ x: x * 16, y, z: z * 16 }))));
    }
    return chunks;
};

/** The rows of a list, read back. A section that stands in another column than its chunk throws. */
export const randomTickRows = ({ x, z, counts, sections }: RandomTickChunks): RandomTickRow[] => {
    let section = 0;
    return counts.map((count, chunk) => {
        const row: [number, number, ...number[]] = [x[chunk]!, z[chunk]!];
        for (const end = section + count; section < end; section++) {
            const [cornerX, y, cornerZ] = sections.corners.slice(section * 3);
            if (cornerX !== row[0] * 16 || cornerZ !== row[1] * 16)
                throw new Error(`section ${section} of chunk ${row[0]},${row[1]} starts at ${cornerX},${cornerZ}`);
            row.push(y!);
        }
        return row;
    });
};
