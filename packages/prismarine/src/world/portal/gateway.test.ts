import type { BlockPosition } from '@jsprismarine/blocks';
import { describe, expect, it } from 'vitest';

import type { GatewayTerrain } from './gateway';
import {
    blockPosAsLong,
    exitSearchChunks,
    findExitPortalXZPosTentative,
    findExitPosition,
    findTallestBlock,
    findValidSpawnInChunk,
    planExit,
    returnGatewayOf
} from './gateway';

const END_STONE = 'minecraft:end_stone';
const BEDROCK = 'minecraft:bedrock';
/** A block that is not a full cube, so it leaves room above end stone. */
const TORCH = 'minecraft:torch';

/**
 * An End of a few blocks, with y 0 to 255 like the vanilla End. Every chunk is loaded unless
 * `unloaded` names it.
 */
class FakeEnd implements GatewayTerrain {
    public readonly minY = 0;
    public readonly maxY = 255;
    private readonly blocks = new Map<string, string>();
    private readonly unloaded = new Set<string>();

    public set(x: number, y: number, z: number, name: string): this {
        this.blocks.set(`${x},${y},${z}`, name);
        return this;
    }

    /** A filled box of one block, inclusive. */
    public fill(from: BlockPosition, to: BlockPosition, name: string): this {
        for (let x = from.x; x <= to.x; x += 1)
            for (let y = from.y; y <= to.y; y += 1) for (let z = from.z; z <= to.z; z += 1) this.set(x, y, z, name);
        return this;
    }

    public unload(x: number, z: number): this {
        this.unloaded.add(`${x},${z}`);
        return this;
    }

    private loaded(x: number, z: number): boolean {
        return !this.unloaded.has(`${x},${z}`);
    }

    public blockAt(x: number, y: number, z: number) {
        if (!this.loaded(x >> 4, z >> 4)) return undefined;
        const name = this.blocks.get(`${x},${y},${z}`) ?? 'minecraft:air';
        return { name, fullBlock: name !== 'minecraft:air' && name !== TORCH };
    }

    public columnTop(x: number, z: number): number | undefined {
        return this.loaded(x >> 4, z >> 4) ? this.maxY + 1 : undefined;
    }

    /** The highest block y in a chunk, or undefined for an empty one. */
    private highestIn(cx: number, cz: number): number | undefined {
        let top: number | undefined;
        for (const key of this.blocks.keys()) {
            const [x, y, z] = key.split(',').map(Number) as [number, number, number];
            if (x >> 4 === cx && z >> 4 === cz && (top === undefined || y > top)) top = y;
        }
        return top;
    }

    public isChunkEmpty(x: number, z: number): boolean | undefined {
        return this.loaded(x, z) ? this.highestIn(x, z) === undefined : undefined;
    }

    public chunkTopY(x: number, z: number): number | undefined {
        if (!this.loaded(x, z)) return undefined;
        const top = this.highestIn(x, z);
        return top === undefined ? this.minY + 15 : Math.floor(top / 16) * 16 + 15;
    }
}

/** The first gateway of the ring, 96 blocks out along +x. */
const EAST_GATEWAY = { x: 96, y: 75, z: 0 };

describe('exitSearchChunks', () => {
    it('covers every chunk the walk can read, from sixteen chunks back of 1024 out to sixteen past it', () => {
        const chunks = exitSearchChunks(EAST_GATEWAY);
        // 1024 / 16 is chunk 64; the walk can step back to 48 and forward from there to 80.
        expect(chunks.map((chunk) => chunk.x).sort((a, b) => a - b)).toEqual(
            Array.from({ length: 33 }, (_, index) => 48 + index)
        );
        expect(new Set(chunks.map((chunk) => chunk.z))).toEqual(new Set([0]));
    });

    it('stays on the origin chunk for a gateway at the origin, whose direction is zero', () => {
        expect(exitSearchChunks({ x: 0, y: 75, z: 0 })).toEqual([{ x: 0, z: 0 }]);
    });
});

describe('findExitPortalXZPosTentative', () => {
    it('walks sixteen chunks past 1024 out when every chunk is void', () => {
        expect(findExitPortalXZPosTentative(new FakeEnd(), EAST_GATEWAY)).toEqual({ x: 1280, z: 0 });
    });

    it('steps back past islands to the first void chunk, then forward to the island edge', () => {
        // Islands in chunks 62 to 64; 61 is void.
        const end = new FakeEnd().set(62 * 16, 60, 0, END_STONE).set(1024, 60, 0, END_STONE);
        end.set(63 * 16, 60, 0, END_STONE);
        // Back from 1024 to 976 (chunk 61, void), then one step forward to 992, which holds stone.
        expect(findExitPortalXZPosTentative(end, EAST_GATEWAY)).toEqual({ x: 992, z: 0 });
    });

    it('names the chunk it needs when that chunk is not loaded', () => {
        const end = new FakeEnd().unload(65, 0);
        expect(findExitPortalXZPosTentative(end, EAST_GATEWAY)).toEqual({ missing: { x: 65, z: 0 } });
    });
});

describe('findValidSpawnInChunk', () => {
    it('lands on the end stone with two blocks of room nearest the origin', () => {
        const end = new FakeEnd()
            .set(1030, 60, 5, END_STONE)
            // A torch is no full block, so it leaves room.
            .set(1025, 60, 5, END_STONE)
            .set(1025, 61, 5, TORCH)
            // Nearer, but bedrock sits on it.
            .set(1024, 60, 5, END_STONE)
            .set(1024, 61, 5, BEDROCK);
        expect(findValidSpawnInChunk(end, { x: 64, z: 0 })).toEqual({ x: 1025, y: 60, z: 5 });
    });

    it('ignores end stone below y 30 in a chunk that reaches above it', () => {
        const end = new FakeEnd().set(1024, 29, 0, END_STONE).set(1030, 40, 0, END_STONE);
        expect(findValidSpawnInChunk(end, { x: 64, z: 0 })).toEqual({ x: 1030, y: 40, z: 0 });
    });

    it('searches from the top section up to y 30 in a chunk whose blocks all lie below it', () => {
        // The top section ends at y 15, and `betweenClosed` takes the smaller corner, so the scan
        // runs y 15 to 30.
        const end = new FakeEnd().set(1024, 15, 0, END_STONE).set(1025, 14, 0, END_STONE);
        expect(findValidSpawnInChunk(end, { x: 64, z: 0 })).toEqual({ x: 1024, y: 15, z: 0 });
    });

    it('finds nothing in a void chunk', () => {
        expect(findValidSpawnInChunk(new FakeEnd(), { x: 64, z: 0 })).toBeUndefined();
    });
});

describe('findTallestBlock', () => {
    it('keeps the first of two equally tall columns, in x then z order', () => {
        const end = new FakeEnd().set(1, 70, 0, END_STONE).set(-1, 70, 0, END_STONE).set(0, 65, 1, END_STONE);
        expect(findTallestBlock(end, { x: 0, y: 75, z: 0 }, 2, true)).toEqual({ x: -1, y: 70, z: 0 });
    });

    it('skips the center column and bedrock unless bedrock counts', () => {
        const end = new FakeEnd().set(0, 90, 0, END_STONE).set(1, 80, 0, BEDROCK).set(0, 60, 1, END_STONE);
        expect(findTallestBlock(end, { x: 0, y: 75, z: 0 }, 1, false)).toEqual({ x: 0, y: 60, z: 1 });
        expect(findTallestBlock(end, { x: 0, y: 75, z: 0 }, 1, true)).toEqual({ x: 0, y: 90, z: 0 });
    });

    it('answers the position itself when no column holds a full block', () => {
        expect(findTallestBlock(new FakeEnd().set(1, 60, 0, TORCH), { x: 0, y: 75, z: 0 }, 1, true)).toEqual({
            x: 0,
            y: 75,
            z: 0
        });
    });
});

describe('the exit of a gateway', () => {
    it('builds an island at y 75 where the walk ends in the void', () => {
        expect(planExit(new FakeEnd(), EAST_GATEWAY)).toEqual({
            island: { x: 1280, y: 75, z: 0 },
            spawn: { x: 1280, y: 75, z: 0 }
        });
    });

    it('lands on the end stone the walk stops at, with no island', () => {
        const end = new FakeEnd().fill({ x: 1040, y: 50, z: 0 }, { x: 1043, y: 60, z: 3 }, END_STONE);
        // 1024 is void, so the walk goes forward to chunk 65 and stops on its stone.
        expect(planExit(end, EAST_GATEWAY)).toEqual({ island: undefined, spawn: { x: 1040, y: 60, z: 0 } });
    });

    it('puts the return gateway ten blocks above the tallest block around the spawn', () => {
        const end = new FakeEnd().set(1280, 75, 0, END_STONE).set(1290, 79, 3, END_STONE);
        const plan = { island: undefined, spawn: { x: 1280, y: 75, z: 0 } };
        expect(returnGatewayOf(end, plan)).toEqual({ x: 1290, y: 89, z: 3 });
    });

    it('sets a traveler down on the tallest block near a known exit that is not its frame', () => {
        // The return gateway's frame: bedrock above and below, which never counts.
        const end = new FakeEnd()
            .set(1290, 88, 3, BEDROCK)
            .set(1291, 88, 3, BEDROCK)
            .set(1290, 90, 3, BEDROCK)
            .set(1287, 79, 3, END_STONE);
        expect(findExitPosition(end, { x: 1290, y: 89, z: 3 })).toEqual({ x: 1287, y: 80, z: 3 });
    });

    it('needs the chunk the walk stopped in before it can plan', () => {
        const end = new FakeEnd().unload(80, 0);
        expect(planExit(end, EAST_GATEWAY)).toEqual({ missing: { x: 80, z: 0 } });
    });
});

describe('blockPosAsLong', () => {
    it("packs a position as Java's BlockPos.asLong does", () => {
        expect(blockPosAsLong({ x: 1, y: 2, z: 3 })).toBe((1n << 38n) | 2n | (3n << 12n));
        expect(blockPosAsLong({ x: -1, y: -1, z: -1 })).toBe(-1n);
    });
});
