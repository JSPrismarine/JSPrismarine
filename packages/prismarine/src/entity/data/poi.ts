/**
 * The points of interest the goals ask for, out of the blocks and out of what
 * the server recorded.
 *
 * Bedrock has no point-of-interest registry at all, so
 * `@jsprismarine/entity-goals` hands the question straight to the server
 * through `GoalWorld.poi` and eleven goals ask it. Java does have one, and
 * `PoiTypes` is a block-to-kind table: a bed is a home, a bell is a meeting
 * point, each of the thirteen job sites is one profession's work site. That is
 * most of what the goals want, so most kinds here are a set of block
 * identifiers and the search is a block search.
 *
 * Two kinds are not blocks. `indoors` and `outdoors` are questions about
 * whether a position has a roof over it, which this answers by looking up.
 *
 * The rest have no marker in the world at all: the warden's
 * `suspicious_location` is a vibration it heard and the dolphin's
 * `buried_treasure` is a structure the generator placed. Those come from
 * {@link PointsOfInterest.record}, so the subsystem that knows puts the
 * position in and the goal reads it back. Nothing invents one.
 *
 * Every search is a box widening one ring at a time and stopping at the first
 * hit, so a villager looking 32 blocks for a bed costs the rings it crosses
 * rather than the 274625 blocks in the cube.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import type { NavigationView } from '@jsprismarine/entity-goals';

import { distance } from './DataEntity';

const MAX_CACHED_BLOCKS = 100_000;
const MAX_CACHED_SHELTER_COLUMNS = 100_000;

/** Two whole block coordinates packed into one safe integer inside the world border. */
const COORDINATE_BITS = 26;
const COORDINATE_RANGE = 2 ** COORDINATE_BITS;
const COORDINATE_MASK = COORDINATE_RANGE - 1;
const columnKeyOf = (x: number, z: number): number => (x & COORDINATE_MASK) * COORDINATE_RANGE + (z & COORDINATE_MASK);

interface PoiCellFacts {
    blockRead: boolean;
    block: string | undefined;
    passableRead: boolean;
    passable: boolean;
    solidRead: boolean;
    solid: boolean;
}

interface ShelterColumnFacts {
    indoorsRead: boolean;
    indoors: EntityPosition | null;
    outdoorsRead: boolean;
    outdoors: EntityPosition | null;
}

interface PoiNavigation {
    blockAt(position: EntityPosition): string | undefined;
    isPassable(position: EntityPosition): boolean;
    isSolid(position: EntityPosition): boolean;
}

/** The thirteen blocks Java's `PoiTypes` makes a villager's work site. */
const JOB_SITES = [
    'minecraft:barrel',
    'minecraft:blast_furnace',
    'minecraft:brewing_stand',
    'minecraft:cartography_table',
    'minecraft:cauldron',
    'minecraft:composter',
    'minecraft:fletching_table',
    'minecraft:grindstone',
    'minecraft:lectern',
    'minecraft:loom',
    'minecraft:smithing_table',
    'minecraft:smoker',
    'minecraft:stonecutter'
] as const;

/**
 * The doors Java's `BlockTags.DOORS` holds, as Bedrock names them.
 *
 * Bedrock writes one identifier per wood, and `minecraft:wooden_door` is the
 * oak one; Java's village door scan treats them all alike.
 *
 * @javaSource BlockTags.DOORS
 */
const DOORS = [
    'minecraft:acacia_door',
    'minecraft:bamboo_door',
    'minecraft:birch_door',
    'minecraft:cherry_door',
    'minecraft:crimson_door',
    'minecraft:dark_oak_door',
    'minecraft:iron_door',
    'minecraft:jungle_door',
    'minecraft:mangrove_door',
    'minecraft:pale_oak_door',
    'minecraft:spruce_door',
    'minecraft:warped_door',
    'minecraft:wooden_door'
] as const;

/**
 * Java's point-of-interest types, by their registry id, and the block each one is.
 *
 * The villager brain asks for these by name, where the goals ask for the bare kinds below. A
 * profession's job site is the block it works at, so these are the thirteen of {@link JOB_SITES}
 * under the profession that owns each, plus the two a village is made of.
 */
const JAVA_POI_BLOCKS: readonly (readonly [string, ReadonlySet<string>])[] = [
    ['minecraft:home', new Set(['minecraft:bed'])],
    ['minecraft:meeting', new Set(['minecraft:bell'])],
    ['minecraft:armorer', new Set(['minecraft:blast_furnace'])],
    ['minecraft:butcher', new Set(['minecraft:smoker'])],
    ['minecraft:cartographer', new Set(['minecraft:cartography_table'])],
    ['minecraft:cleric', new Set(['minecraft:brewing_stand'])],
    ['minecraft:farmer', new Set(['minecraft:composter'])],
    ['minecraft:fisherman', new Set(['minecraft:barrel'])],
    ['minecraft:fletcher', new Set(['minecraft:fletching_table'])],
    ['minecraft:leatherworker', new Set(['minecraft:cauldron'])],
    ['minecraft:librarian', new Set(['minecraft:lectern'])],
    ['minecraft:mason', new Set(['minecraft:stonecutter'])],
    ['minecraft:shepherd', new Set(['minecraft:loom'])],
    ['minecraft:toolsmith', new Set(['minecraft:smithing_table'])],
    ['minecraft:weaponsmith', new Set(['minecraft:grindstone'])]
];

/** The Java point-of-interest types {@link PointsOfInterest.within} can list. */
export const JAVA_POI_TYPES: readonly string[] = JAVA_POI_BLOCKS.map(([type]) => type);

/**
 * The blocks that mark each kind of point of interest.
 *
 * `bed`, `home` and `hide` are one kind under three names, because the
 * villager's raid hiding place is its own house and Java's `PoiTypes.HOME` is
 * the bed in it. `village` and `meeting` are the bell, which is what Java
 * centers a village on, with the beds as the fallback for a village that has
 * no bell yet.
 *
 * @javaSource PoiTypes.HOME
 */
const POI_BLOCKS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
    ['bed', new Set(['minecraft:bed'])],
    ['home', new Set(['minecraft:bed'])],
    ['hide', new Set(['minecraft:bed'])],
    ['door', new Set<string>(DOORS)],
    ['meeting', new Set(['minecraft:bell'])],
    ['village', new Set(['minecraft:bell', 'minecraft:bed'])],
    ['work', new Set<string>(JOB_SITES)],
    ['composter', new Set(['minecraft:composter'])],
    ...JAVA_POI_BLOCKS,
    ['noteblock', new Set(['minecraft:noteblock'])]
]);

/** Every block identifier the POI index needs to keep. */
const POI_MARKER_BLOCKS = new Set([...POI_BLOCKS.values()].flatMap((markers) => [...markers]));

/** The two kinds that are a question about the blocks above a position rather than a block. */
const SHELTER_KINDS = new Set(['indoors', 'outdoors']);

/**
 * How far up a roof counts, in blocks.
 *
 * Java asks the motion-blocking heightmap whether anything is above the
 * position. With no heightmap here the scan is bounded, and 16 blocks covers
 * every village building Java's structures place.
 */
const ROOF_HEIGHT = 16;

/**
 * How far above and below a search looks, in blocks.
 *
 * Java's `PoiManager` searches whole chunk sections; the goals ask for radii
 * up to 64, and searching that far up and down costs more than it finds. Four
 * blocks reaches the floor below the entity and the floor above it.
 */
const SEARCH_HEIGHT = 4;

/** Bounds retained search results and chunk indexes. */
const MAX_CACHED_SEARCHES = 50_000;
const MAX_CACHED_MARKER_BANDS = 1_024;
/** How many changed chunks the index tracks before it starts over with every cache. */
const MAX_TRACKED_CHUNK_WRITES = 65_536;

/** What the index reads to answer a search. */
export interface PoiWorld {
    /** The blocks as the path finder reads them, which is where the markers are. */
    navigation(): NavigationView;
}

/**
 * The points of interest of one dimension.
 *
 * One index per runtime rather than one per entity: a bell is a bell whoever
 * is looking at it, and the recorded points are the dimension's too.
 */
export class PointsOfInterest {
    /** The positions a subsystem recorded, by kind. */
    private readonly recorded = new Map<string, EntityPosition[]>();
    private readonly blockCache = new Map<number, Map<number, PoiCellFacts>>();
    /** Each band's markers, with its chunk's write count when they were read. */
    private readonly markerChunkBands = new Map<
        string,
        { readonly writes: number; readonly cells: ReadonlyMap<string, readonly EntityPosition[]> }
    >();
    /** Each column's shelter answers, with its chunk's write count when they were read. */
    private readonly shelterColumns = new Map<
        number,
        { readonly writes: number; readonly centerYs: Map<number, ShelterColumnFacts> }
    >();
    /**
     * How many times each chunk changed, by chunk key. A cached band or column is current while
     * its chunk's count is the one it was read at, so one chunk's change leaves the rest cached.
     */
    private readonly chunkWrites = new Map<number, number>();
    private readonly searchCache = new Map<string, EntityPosition | null>();
    private blockCacheGeneration = 0;
    private cachedBlockCacheGeneration = 0;
    private cachedBlockCount = 0;
    private cachedShelterColumnCount = 0;

    public constructor(private readonly world: PoiWorld) {}

    /** Clears block reads before the next entity tick. */
    public resetBlockCache(): void {
        this.prepareBlockCache();
        this.blockCache.clear();
        this.cachedBlockCount = 0;
    }

    /**
     * Invalidates cached block reads after the world changes a block.
     * @param chunkX - The changed chunk's x coordinate; omit both coordinates to clear every chunk.
     * @param chunkZ - The changed chunk's z coordinate.
     */
    public invalidateBlockCache(chunkX?: number, chunkZ?: number): void {
        if (chunkX === undefined || chunkZ === undefined || this.chunkWrites.size >= MAX_TRACKED_CHUNK_WRITES) {
            this.blockCacheGeneration += 1;
            return;
        }

        const key = columnKeyOf(chunkX, chunkZ);
        this.chunkWrites.set(key, (this.chunkWrites.get(key) ?? 0) + 1);
        // A finished search may have read the chunk, and so may this tick's block reads.
        this.searchCache.clear();
        this.blockCache.clear();
        this.cachedBlockCount = 0;
    }

    /** How many times a chunk changed since the caches last started over. */
    private writesIn(chunkX: number, chunkZ: number): number {
        return this.chunkWrites.get(columnKeyOf(chunkX, chunkZ)) ?? 0;
    }

    /**
     * Records a point of interest that no block marks.
     *
     * This is how the warden's `suspicious_location` and the dolphin's
     * `buried_treasure` arrive: the vibration listener and the generator know
     * where they are, and the goals do not.
     */
    public record(kind: string, at: EntityPosition): void {
        const points = this.recorded.get(kind) ?? [];
        points.push(at);
        this.recorded.set(kind, points);
    }

    /** Forgets every recorded point of one kind. */
    public forget(kind: string): void {
        this.recorded.delete(kind);
    }

    /** Whether this index knows how to answer a kind at all. */
    public knows(kind: string): boolean {
        return POI_BLOCKS.has(kind) || SHELTER_KINDS.has(kind) || this.recorded.has(kind);
    }

    /**
     * The nearest point of interest of a kind.
     *
     * @returns Its position, or undefined when nothing of the kind is within
     *   the radius. A kind this index has no marker for and nothing recorded
     *   under answers undefined, which keeps the goal asleep rather than
     *   sending it somewhere invented.
     */
    public nearest(kind: string, center: EntityPosition, radius: number): EntityPosition | undefined {
        const nearestRecorded = this.nearestRecorded(kind, center, radius);
        if (nearestRecorded !== undefined) return nearestRecorded;

        this.prepareBlockCache();
        const key = searchKey(kind, center, radius);
        if (this.searchCache.has(key)) {
            const cached = this.searchCache.get(key);
            return cached === null || cached === undefined ? undefined : { ...cached };
        }

        // Build the view lazily; marker bands and shelter columns keep the expensive reads.
        const navigation = this.cachedNavigation(this.world.navigation());

        const markers = POI_BLOCKS.get(kind);
        let found: EntityPosition | undefined;
        if (markers !== undefined) found = this.nearestMarker(center, radius, markers, navigation);

        if (SHELTER_KINDS.has(kind)) {
            const indoors = kind === 'indoors';
            found = this.nearestShelter(center, radius, indoors, navigation);
        }

        if (this.searchCache.size >= MAX_CACHED_SEARCHES) this.searchCache.clear();
        this.searchCache.set(key, found ?? null);
        return found === undefined ? undefined : { ...found };
    }

    /**
     * Every block of a kind within a radius, nearest first.
     *
     * @returns The block positions themselves, unlike {@link nearest}, which answers where to stand.
     *   Empty for a kind no block marks.
     */
    public within(kind: string, center: EntityPosition, radius: number): EntityPosition[] {
        const markers = POI_BLOCKS.get(kind);
        if (markers === undefined) return [];

        this.prepareBlockCache();
        const navigation = this.cachedNavigation(this.world.navigation());
        const origin = { x: Math.floor(center.x), y: Math.floor(center.y), z: Math.floor(center.z) };
        const lastRing = Math.floor(radius);
        const found: EntityPosition[] = [];
        for (
            let chunkX = Math.floor((origin.x - lastRing) / 16);
            chunkX <= Math.floor((origin.x + lastRing) / 16);
            chunkX += 1
        ) {
            for (
                let chunkZ = Math.floor((origin.z - lastRing) / 16);
                chunkZ <= Math.floor((origin.z + lastRing) / 16);
                chunkZ += 1
            ) {
                for (const identifier of markers) {
                    for (const cell of this.markerCells(chunkX, chunkZ, origin.y, navigation).get(identifier) ?? []) {
                        if (
                            Math.abs(cell.y - origin.y) <= SEARCH_HEIGHT &&
                            Math.max(Math.abs(cell.x - origin.x), Math.abs(cell.z - origin.z)) <= lastRing
                        ) {
                            found.push({ ...cell });
                        }
                    }
                }
            }
        }
        return found.sort((a, b) => distance(center, a) - distance(center, b));
    }

    private nearestShelter(
        center: EntityPosition,
        radius: number,
        indoors: boolean,
        navigation: PoiNavigation
    ): EntityPosition | undefined {
        const origin = { x: Math.floor(center.x), y: Math.floor(center.y), z: Math.floor(center.z) };
        const lastRing = Math.floor(radius);
        for (let ring = 0; ring <= lastRing; ring += 1) {
            for (let dx = -ring; dx <= ring; dx += 1) {
                for (let dz = -ring; dz <= ring; dz += 1) {
                    if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
                    const found = this.shelterAtColumn(origin.x + dx, origin.z + dz, origin.y, indoors, navigation);
                    if (found !== undefined) return found;
                }
            }
        }
        return undefined;
    }

    private shelterAtColumn(
        x: number,
        z: number,
        centerY: number,
        indoors: boolean,
        navigation: PoiNavigation
    ): EntityPosition | undefined {
        const key = columnKeyOf(x, z);
        const writes = this.writesIn(Math.floor(x / 16), Math.floor(z / 16));
        let column = this.shelterColumns.get(key);
        if (column !== undefined && column.writes !== writes) {
            this.shelterColumns.delete(key);
            this.cachedShelterColumnCount -= column.centerYs.size;
            column = undefined;
        }
        let centerYs = column?.centerYs;
        const cached = centerYs?.get(centerY);
        if (cached !== undefined) {
            const result = indoors ? cached.indoors : cached.outdoors;
            const wasRead = indoors ? cached.indoorsRead : cached.outdoorsRead;
            if (wasRead) return result === null ? undefined : { ...result };
        }

        let found: EntityPosition | undefined;
        for (let y = centerY - SEARCH_HEIGHT; y <= centerY + SEARCH_HEIGHT; y += 1) {
            found = sheltered(navigation, { x, y, z }, indoors);
            if (found !== undefined) break;
        }

        if (cached === undefined && this.cachedShelterColumnCount >= MAX_CACHED_SHELTER_COLUMNS) {
            this.shelterColumns.clear();
            this.cachedShelterColumnCount = 0;
            centerYs = undefined;
        }

        const facts = cached ?? {
            indoorsRead: false,
            indoors: null,
            outdoorsRead: false,
            outdoors: null
        };
        if (indoors) {
            facts.indoorsRead = true;
            facts.indoors = found ?? null;
        } else {
            facts.outdoorsRead = true;
            facts.outdoors = found ?? null;
        }

        if (cached === undefined) {
            centerYs = centerYs ?? new Map<number, ShelterColumnFacts>();
            centerYs.set(centerY, facts);
            this.shelterColumns.set(key, { writes, centerYs });
            this.cachedShelterColumnCount += 1;
        }

        return found === undefined ? undefined : { ...found };
    }

    private nearestMarker(
        center: EntityPosition,
        radius: number,
        markers: ReadonlySet<string>,
        navigation: PoiNavigation
    ): EntityPosition | undefined {
        const origin = { x: Math.floor(center.x), y: Math.floor(center.y), z: Math.floor(center.z) };
        const lastRing = Math.floor(radius);
        if (!(lastRing >= 0)) return undefined;

        const minChunkX = Math.floor((origin.x - lastRing) / 16);
        const maxChunkX = Math.floor((origin.x + lastRing) / 16);
        const minChunkZ = Math.floor((origin.z - lastRing) / 16);
        const maxChunkZ = Math.floor((origin.z + lastRing) / 16);
        let best:
            | { readonly cell: EntityPosition; readonly ring: number; readonly dx: number; readonly dz: number }
            | undefined;

        for (let chunkX = minChunkX; chunkX <= maxChunkX; chunkX += 1) {
            for (let chunkZ = minChunkZ; chunkZ <= maxChunkZ; chunkZ += 1) {
                for (const identifier of markers) {
                    for (const cell of this.markerCells(chunkX, chunkZ, origin.y, navigation).get(identifier) ?? []) {
                        if (Math.abs(cell.y - origin.y) > SEARCH_HEIGHT) continue;
                        const dx = cell.x - origin.x;
                        const dz = cell.z - origin.z;
                        const ring = Math.max(Math.abs(dx), Math.abs(dz));
                        if (ring > lastRing) continue;
                        if (
                            best !== undefined &&
                            (ring > best.ring ||
                                (ring === best.ring &&
                                    (dx > best.dx ||
                                        (dx === best.dx &&
                                            (dz > best.dz || (dz === best.dz && cell.y >= best.cell.y))))))
                        )
                            continue;
                        best = { cell, ring, dx, dz };
                    }
                }
            }
        }

        return best === undefined ? undefined : { x: best.cell.x + 0.5, y: best.cell.y + 1, z: best.cell.z + 0.5 };
    }

    /**
     * The markers in one chunk around a height: every marker in a band from {@link SEARCH_HEIGHT}
     * below the height's chunk section to as far above it, which the caller narrows to
     * {@link SEARCH_HEIGHT} of its own height.
     *
     * Bands are kept by section rather than by exact height, so searches from anywhere in one
     * section share them: a wide search, such as a villager looking for the nearest village,
     * reads a few hundred chunks, and bands kept by height let two searches at different heights
     * push each other's out of the cache.
     */
    private markerCells(
        chunkX: number,
        chunkZ: number,
        centerY: number,
        navigation: PoiNavigation
    ): ReadonlyMap<string, readonly EntityPosition[]> {
        const sectionY = centerY >> 4;
        const key = `${chunkX},${chunkZ},${sectionY}`;
        const writes = this.writesIn(chunkX, chunkZ);
        const cached = this.markerChunkBands.get(key);
        if (cached !== undefined && cached.writes === writes) return cached.cells;

        // The oldest band goes first, so one wide search does not empty the cache for the rest.
        if (this.markerChunkBands.size >= MAX_CACHED_MARKER_BANDS) {
            const [oldest] = this.markerChunkBands.keys();
            if (oldest !== undefined) this.markerChunkBands.delete(oldest);
        }

        const cells = new Map<string, EntityPosition[]>();
        const firstX = chunkX * 16;
        const firstZ = chunkZ * 16;
        for (let x = firstX; x < firstX + 16; x += 1) {
            for (let z = firstZ; z < firstZ + 16; z += 1) {
                for (let y = sectionY * 16 - SEARCH_HEIGHT; y < (sectionY + 1) * 16 + SEARCH_HEIGHT; y += 1) {
                    const position = { x, y, z };
                    const identifier = navigation.blockAt(position);
                    if (identifier === undefined || !POI_MARKER_BLOCKS.has(identifier)) continue;
                    const positions = cells.get(identifier) ?? [];
                    positions.push(position);
                    cells.set(identifier, positions);
                }
            }
        }

        this.markerChunkBands.set(key, { writes, cells });
        return cells;
    }

    /** The nearest recorded point of a kind, or undefined when none is in range. */
    private nearestRecorded(kind: string, center: EntityPosition, radius: number): EntityPosition | undefined {
        let nearest: EntityPosition | undefined;
        let away = radius;
        for (const point of this.recorded.get(kind) ?? []) {
            const range = distance(center, point);
            if (range > away) continue;
            nearest = point;
            away = range;
        }
        return nearest;
    }

    private cachedNavigation(navigation: NavigationView): PoiNavigation {
        return {
            blockAt: (position) => {
                const facts = this.factsAt(position);
                if (!facts.blockRead) {
                    facts.block = navigation.blockAt(position);
                    facts.blockRead = true;
                }
                return facts.block;
            },
            isPassable: (position) => {
                const facts = this.factsAt(position);
                if (!facts.passableRead) {
                    facts.passable = navigation.isPassable(position);
                    facts.passableRead = true;
                }
                return facts.passable;
            },
            isSolid: (position) => {
                const facts = this.factsAt(position);
                if (!facts.solidRead) {
                    facts.solid = navigation.isSolid(position);
                    facts.solidRead = true;
                }
                return facts.solid;
            }
        };
    }

    private factsAt(position: EntityPosition): PoiCellFacts {
        this.prepareBlockCache();

        const key = columnKeyOf(position.x, position.z);
        let heights = this.blockCache.get(key);
        const existing = heights?.get(position.y);
        if (existing !== undefined) return existing;

        if (this.cachedBlockCount >= MAX_CACHED_BLOCKS) {
            this.blockCache.clear();
            this.cachedBlockCount = 0;
            heights = undefined;
        }
        const facts: PoiCellFacts = {
            blockRead: false,
            block: undefined,
            passableRead: false,
            passable: false,
            solidRead: false,
            solid: false
        };
        heights = heights ?? new Map<number, PoiCellFacts>();
        heights.set(position.y, facts);
        this.blockCache.set(key, heights);
        this.cachedBlockCount += 1;
        return facts;
    }

    private prepareBlockCache(): void {
        if (this.cachedBlockCacheGeneration === this.blockCacheGeneration) return;
        this.blockCache.clear();
        this.markerChunkBands.clear();
        this.shelterColumns.clear();
        this.searchCache.clear();
        this.chunkWrites.clear();
        this.cachedBlockCacheGeneration = this.blockCacheGeneration;
        this.cachedBlockCount = 0;
        this.cachedShelterColumnCount = 0;
    }
}

/** The block search depends on whole-block coordinates and the floored radius. */
const searchKey = (kind: string, center: EntityPosition, radius: number): string =>
    `${kind}|${Math.floor(center.x)},${Math.floor(center.y)},${Math.floor(center.z)}|${Math.floor(radius)}`;

/** A cell the entity could stand in that has a roof over it, or that has none. */
const sheltered = (navigation: PoiNavigation, cell: EntityPosition, indoors: boolean): EntityPosition | undefined => {
    if (!navigation.isPassable(cell)) return undefined;
    if (hasRoof(navigation, cell) !== indoors) return undefined;
    return { x: cell.x + 0.5, y: cell.y, z: cell.z + 0.5 };
};

/** Whether anything solid stands within {@link ROOF_HEIGHT} blocks above a cell. */
const hasRoof = (navigation: PoiNavigation, cell: EntityPosition): boolean => {
    for (let above = 1; above <= ROOF_HEIGHT; above += 1)
        if (navigation.isSolid({ x: cell.x, y: cell.y + above, z: cell.z })) return true;
    return false;
};
