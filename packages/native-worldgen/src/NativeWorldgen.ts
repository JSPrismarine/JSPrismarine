import { bindNative } from '@jsprismarine/native-library/ffi';
import type { BoundNative, FfiSignature } from '@jsprismarine/native-library/ffi';
import { NativeLibraryError } from '@jsprismarine/errors/native-library';
import { NativeWorldgenErrors } from '@jsprismarine/errors/native-worldgen';

import { locateLibrary } from './library';

/** The interface version this binding speaks; it must equal the library's `JWG_ABI_VERSION`. */
export const ABI_VERSION = 4;

/** The doubles each layer takes in the parameters `jwg_stack_create` reads. */
const LAYER_PARAMS = 6;

/** The columns of a chunk. */
const CHUNK_COLUMNS = 256;

/** The programs an aquifer reads, `JWG_AQUIFER_PROGRAMS` in the C. */
const AQUIFER_PROGRAMS = 6;

/** The words of the report `jwg_terrain_fill` writes, `JWG_TERRAIN_REPORT_*` in the C. */
const TERRAIN_REPORT = { filled: 0, solid: 1, open: 2, codeCount: 3, codes: 4, words: 9 } as const;

/** What stands in for a beard of no rows, which the library does not read. */
const NO_BEARD = new Float32Array(1);

/** The C interface (`native/include/jsp_native_worldgen.h`), one method per exported function. */
interface NativeSymbols {
    jwg_abi_version(): number;
    jwg_stack_create(perms: Uint8Array, params: Float64Array, count: number): number;
    jwg_stack_destroy(handle: number): void;
    jwg_stack_get3(handle: number, x: number, y: number, z: number): number;
    jwg_stack_fill(handle: number, xyz: Float64Array, out: Float64Array, count: number): void;
    jwg_program_create(
        nodes: Int32Array,
        nodeCount: number,
        constants: Float64Array,
        constantCount: number,
        links: Int32Array,
        linkCount: number,
        stacks: Float64Array,
        stackCount: number,
        cacheSlots: number
    ): number;
    jwg_program_destroy(handle: number): void;
    jwg_program_eval(handle: number, x: number, y: number, z: number): number;
    jwg_climate_create(
        bounds: Float64Array,
        childStarts: Uint32Array,
        childCounts: Uint32Array,
        valueIndices: Int32Array,
        firstLeafRanks: Uint32Array,
        nodeCount: number,
        children: Uint32Array,
        childTotal: number,
        maxDepth: number,
        exclusiveMaximum: number
    ): number;
    jwg_climate_destroy(handle: number): void;
    jwg_climate_find(
        handle: number,
        candidate: number,
        temperature: number,
        humidity: number,
        continentalness: number,
        erosion: number,
        depth: number,
        weirdness: number
    ): number;
    jwg_biome_jitter(seedHi: number, seedLo: number, x: number, y: number, z: number): number;
    jwg_cell_create(
        nodes: Int32Array,
        nodeCount: number,
        constants: Float64Array,
        constantCount: number,
        cellCount: number,
        xz: number,
        y: number
    ): number;
    jwg_cell_destroy(handle: number): void;
    jwg_cell_fill(handle: number, corners: Float64Array, out: Float64Array): void;
    jwg_terrain_create(
        cells: number,
        inputs: Float64Array,
        aquifer: Float64Array,
        seed: Float64Array,
        settings: Int32Array
    ): number;
    jwg_terrain_destroy(handle: number): void;
    jwg_terrain_fill(
        handle: number,
        frame: Int32Array,
        beard: Float32Array,
        blocks: Uint16Array,
        tops: Int32Array,
        ticks: Int32Array,
        report: Int32Array
    ): number;
    jwg_surface_create(
        ops: Int32Array,
        opCount: number,
        conditions: Float64Array,
        conditionCount: number,
        biomeSets: Uint32Array,
        biomeSetWords: number,
        biomeWords: number,
        veins: Float64Array,
        veinCount: number,
        stateCount: number,
        zoomHi: number,
        zoomLo: number,
        emptyState: number,
        floorIsOpening: number
    ): number;
    jwg_surface_destroy(handle: number): void;
    jwg_surface_chunk(
        handle: number,
        frame: Int32Array,
        columns: Float64Array,
        slots: Uint16Array,
        categories: Uint8Array,
        states: Int32Array,
        biomes: Int32Array,
        verdicts: Uint8Array,
        spans: Int32Array,
        handed: Int32Array
    ): number;
    jwg_tunnel_walk(
        seed: number,
        x: number,
        y: number,
        z: number,
        horizontalMultiplier: number,
        verticalMultiplier: number,
        thickness: number,
        horizontalRotation: number,
        verticalRotation: number,
        distance: number,
        yScale: number,
        sines: Float32Array,
        rounds: number,
        ellipsoids: Float64Array,
        tunnels: Float64Array
    ): number;
}

const signatures: { readonly [Name in keyof NativeSymbols]: FfiSignature } = {
    jwg_abi_version: ['i32', []],
    jwg_stack_create: ['f64', ['buffer', 'buffer', 'i32']],
    jwg_stack_destroy: ['void', ['f64']],
    jwg_stack_get3: ['f64', ['f64', 'f64', 'f64', 'f64']],
    jwg_stack_fill: ['void', ['f64', 'buffer', 'buffer', 'i32']],
    jwg_program_create: ['f64', ['buffer', 'i32', 'buffer', 'i32', 'buffer', 'i32', 'buffer', 'i32', 'i32']],
    jwg_program_destroy: ['void', ['f64']],
    jwg_program_eval: ['f64', ['f64', 'f64', 'f64', 'f64']],
    jwg_climate_create: [
        'f64',
        ['buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'i32', 'buffer', 'i32', 'i32', 'i32']
    ],
    jwg_climate_destroy: ['void', ['f64']],
    jwg_climate_find: ['f64', ['f64', 'f64', 'f64', 'f64', 'f64', 'f64', 'f64', 'f64']],
    jwg_biome_jitter: ['f64', ['f64', 'f64', 'f64', 'f64', 'f64']],
    jwg_cell_create: ['f64', ['buffer', 'i32', 'buffer', 'i32', 'i32', 'i32', 'i32']],
    jwg_cell_destroy: ['void', ['f64']],
    jwg_cell_fill: ['void', ['f64', 'buffer', 'buffer']],
    jwg_terrain_create: ['f64', ['f64', 'buffer', 'buffer', 'buffer', 'buffer']],
    jwg_terrain_destroy: ['void', ['f64']],
    jwg_terrain_fill: ['i32', ['f64', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer']],
    jwg_surface_create: [
        'f64',
        ['buffer', 'i32', 'buffer', 'i32', 'buffer', 'i32', 'i32', 'buffer', 'i32', 'i32', 'f64', 'f64', 'i32', 'i32']
    ],
    jwg_surface_destroy: ['void', ['f64']],
    jwg_surface_chunk: [
        'i32',
        ['f64', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer', 'buffer']
    ],
    jwg_tunnel_walk: [
        'i32',
        [
            'f64',
            'f64',
            'f64',
            'f64',
            'f64',
            'f64',
            'f64',
            'f64',
            'f64',
            'i32',
            'f64',
            'buffer',
            'i32',
            'buffer',
            'buffer'
        ]
    ]
};

/** The layout of the surface program's records and results, `JWG_SURFACE_*` in the C. */
export const NativeSurfaceLayout = {
    /** The state of a block handed back because it reached a condition the C does not answer. */
    fallback: -2,
    /** A vein cell whose density cannot be positive anywhere. */
    barren: 1,
    conditionDoubles: 7,
    veinDoubles: 12,
    columnFields: 6,
    frameFields: 20,
    /** The ints of one state: its slot in the chunk or -1, and whether the C may write it in place. */
    stateFields: 2,
    /** The ints of one biome cell: its id, and the lowest row its column has that id from up to it. */
    biomeFields: 2,
    /** The ints the C notes down for each block of the column it walks. */
    spanFields: 3,
    /**
     * The ints of one block handed back: its index and its state, then for a fallback the stone
     * depth above and below and the water height.
     */
    handedFields: 5,
    /** The water height a fallback has where no fluid sits above. */
    noWater: -2147483648
} as const;

/** What a chunk's slot holds to the surface pass, the category byte `jwg_surface_chunk` reads. */
export const NativeSurfaceCategory = {
    air: 0,
    /** Water or lava. */
    fluid: 1,
    solid: 2,
    /** The solid block that only stands for whatever a rule places, and is air where none does. */
    placeholder: 3
} as const;

/** The condition record types of the surface program. */
export const NativeSurfaceCondition = {
    biome: 0,
    noise: 1,
    verticalGradient: 2,
    yAbove: 3,
    water: 4,
    steep: 6,
    hole: 7,
    abovePreliminarySurface: 8,
    stoneDepth: 9,
    /** A condition the C does not answer, such as temperature; the block falls back. */
    unanswered: 10,
    /** A vertical gradient drawing from Java's legacy random source. */
    verticalGradientLegacy: 11
} as const;

/** What {@link NativeWorldgen.createSurface} needs: a material rule program laid out for the C. */
export interface NativeSurfaceSource {
    /** The program's ops, three words each. */
    readonly ops: Int32Array;
    /** {@link NativeSurfaceLayout.conditionDoubles} doubles per condition. */
    readonly conditions: Float64Array;
    /** The biome conditions' membership bitsets, {@link biomeWords} words each. */
    readonly biomeSets: Uint32Array;
    readonly biomeWords: number;
    /** {@link NativeSurfaceLayout.veinDoubles} doubles per ore vein. */
    readonly veins: Float64Array;
    /** The density, richness and gap programs the vein records name, kept alive with the program. */
    readonly programs: readonly NativeDensityProgram[];
    readonly stateCount: number;
    /** The state a placeholder becomes where no rule places anything; absent without placeholders. */
    readonly emptyState?: number;
    /**
     * Whether a `stone_depth` ceiling counts the world's floor as an opening, as 26.3's surface
     * pass does by looking one block below the world. 26.4's terrain pass stops at the lowest
     * block, so false there. Absent counts it, as 26.3 does.
     */
    readonly floorIsOpening?: boolean;
    /** The biome jitter seed's unsigned high and low 32 bits. */
    readonly zoomSeed: readonly [number, number];
}

/** The codes {@link NativeTerrain.fill} names a terrain's blocks by, `JWG_FLUID_*` in the C. */
export const NativeFluid = {
    air: 0,
    water: 1,
    lava: 2,
    /** The dimension's default fluid when it is neither water, lava nor air. */
    other: 3,
    /** No fluid: the dimension's default block. */
    none: 4
} as const;

/** The noise aquifer of a {@link NativeTerrainSource}, as `@jsprismarine/worldgen`'s `NoiseBasedAquifer` reads it. */
export interface NativeAquiferSource {
    /** The barrier, floodedness, spread, lava, exclusion and surface level programs, in that order. */
    readonly programs: readonly NativeDensityProgram[];
    /** The aquifer's Xoroshiro positional seed as four unsigned 32-bit lanes, low half first. */
    readonly seedLanes: readonly [number, number, number, number];
}

/** What {@link NativeWorldgen.createTerrain} needs: the terrain of one dimension of one seed. */
export interface NativeTerrainSource {
    /** The final density's cell program, whose cells divide a chunk and the height evenly. */
    readonly cells: NativeCellProgram;
    /** The program of each interpolated cell's input, in the order the cell program numbers them. */
    readonly inputs: readonly NativeDensityProgram[];
    /** The dimension's noise aquifer, or undefined where the global fluid fills every open block. */
    readonly aquifer: NativeAquiferSource | undefined;
    readonly minY: number;
    readonly height: number;
    readonly seaLevel: number;
    /** One of {@link NativeFluid}'s codes but `none`. */
    readonly defaultFluid: number;
    /** The default block's code: `none`, unless the block is air or one of the fluids. */
    readonly defaultBlock: number;
}

/** What the beardifier gives each block of a chunk's columns between two heights; it gives 0 elsewhere. */
export interface NativeBeard {
    /** The values, x-major, then z, then y. */
    readonly values: Float32Array;
    /** The lowest y they cover. */
    readonly minY: number;
    /** How many blocks of each column they cover, which may be none. */
    readonly sizeY: number;
}

/** One chunk's terrain, in buffers the next {@link NativeTerrain.fill} writes over. */
export interface NativeTerrainBlocks {
    /** The {@link NativeFluid} codes of the blocks written, in the order the cell walk comes to them. */
    readonly codes: readonly number[];
    /** Each block's place in `codes` plus one, or 0 for air, x-major, then z, then y. */
    readonly blocks: Uint16Array;
    /** The highest y of each column that is not air, or one below the lowest, x-major, then z. */
    readonly tops: Int32Array;
    /** The indexes in `blocks` of the fluids that want a tick, in the cell walk's order. */
    readonly ticks: Int32Array;
    /**
     * How many cells had their density filled in, block by block: those their corners leave
     * undecided, and the open ones where the aquifer asked for it.
     */
    readonly filledCells: number;
    /** How many cells their corners showed to be all solid. */
    readonly solidCells: number;
    /** How many cells their corners showed to be all open. */
    readonly openCells: number;
}

/**
 * The doubles of one ellipsoid of a {@link NativeTunnel}, `JWG_ELLIPSOID_FIELDS` in the C: its
 * center's x, y and z, its horizontal and vertical radius, and the steps its tunnel had left.
 */
export const ELLIPSOID_FIELDS = 6;

/** The doubles the C writes for one tunnel, `JWG_TUNNEL_FIELDS`: its thickness and where its ellipsoids end. */
const TUNNEL_FIELDS = 2;

/** A tunnel and the two branches it can split into, `JWG_MAX_TUNNELS` in the C. */
const MAX_TUNNELS = 3;

/** The entries of Java's sine table, `JWG_SINE_STEPS` in the C. */
const SINE_STEPS = 65536;

/** What {@link NativeWorldgen.walkTunnel} needs: where one tunnel of a cave starts, and the shape it has. */
export interface NativeTunnelStart {
    /** The seed of the tunnel's own random, which reads its low 48 bits. */
    readonly seed: bigint;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly horizontalRadiusMultiplier: number;
    readonly verticalRadiusMultiplier: number;
    /** How wide the tunnel is at its middle. One wider than 1 splits in two on its way. */
    readonly thickness: number;
    readonly horizontalRotation: number;
    readonly verticalRotation: number;
    /** How many steps the tunnel takes, a whole number of at least 2. */
    readonly distance: number;
    /** How tall the tunnel is for its width, up to where it splits. */
    readonly yScale: number;
}

/** One tunnel {@link NativeWorldgen.walkTunnel} walked. */
export interface NativeTunnel {
    readonly thickness: number;
    /** {@link ELLIPSOID_FIELDS} doubles for each ellipsoid the tunnel opens, in walking order. */
    readonly ellipsoids: Float64Array;
}

/** The 32-bit words of one cell program record, `JWG_CELL_WORDS` in the C. */
export const CELL_WORDS = 6;

/**
 * A cell program, as `@jsprismarine/worldgen`'s `CellProgram` lays a density tree out: records of
 * {@link CELL_WORDS} words, root first, the constants they name, how many `interpolated` cells
 * they read, and the cell's size.
 */
export interface NativeCellSource {
    readonly nodes: Int32Array;
    readonly constants: Float64Array;
    readonly cellCount: number;
    readonly xz: number;
    readonly y: number;
}

/**
 * A climate search tree, as `@jsprismarine/worldgen`'s climate index flattens it: per node, seven
 * min/max pairs in `bounds`, its child range, its leaf value index (-1 for a subtree) and its first
 * leaf rank, then the child list.
 */
export interface NativeClimateSource {
    readonly bounds: Float64Array;
    readonly childStarts: Uint32Array;
    readonly childCounts: Uint32Array;
    readonly valueIndices: Int32Array;
    readonly firstLeafRanks: Uint32Array;
    readonly children: Uint32Array;
    /** The most nodes from the root through one leaf. */
    readonly maxDepth: number;
    /**
     * Whether a parameter's maximum is exclusive, as Java 26.4 measures it: a target above a range
     * lies one step further out, measured from `max - 1`. False or absent keeps 26.3's arithmetic.
     */
    readonly exclusiveMaximum?: boolean;
}

/** The 32-bit words of one density program record, `JWG_PROGRAM_WORDS` in the C. */
export const PROGRAM_WORDS = 6;

/**
 * A density program, as `@jsprismarine/worldgen` encodes a density function tree: records of
 * {@link PROGRAM_WORDS} words, root first, with the constants, link lists and noise stacks they
 * name, and the number of memo slots its caches use.
 */
export interface NativeProgramSource {
    readonly nodes: Int32Array;
    readonly constants: Float64Array;
    readonly links: Int32Array;
    /** The stacks its noise records sample; they have to outlive the program. */
    readonly stacks: readonly NativeNoiseStack[];
    readonly cacheSlots: number;
}

/**
 * One octave of a noise stack, as `@jsprismarine/worldgen`'s `NoiseStack` holds it: a Perlin
 * noise's permutation table and offsets, the factor its coordinates are scaled by, and its weight.
 */
export interface NativeNoiseLayer {
    /** The 256-entry permutation table. */
    readonly permutation: ArrayLike<number>;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly offsetZ: number;
    readonly frequency: number;
    /** The octave's weight, a single-precision value. */
    readonly amplitude: number;
    /**
     * `SmearedPerlinNoise`'s `fudgeYScale`: the step the lattice's y fraction snaps down to, as
     * old blended noise samples. Absent or 0 for plain Perlin noise.
     */
    readonly smearY?: number;
}

/**
 * The library, loaded once for this thread. Every call is synchronous, and each thread that
 * loads it gets its own binding; stacks belong to the thread that made them.
 */
export class NativeWorldgen {
    private readonly bound: BoundNative<NativeSymbols>;
    /** Frees a stack nobody destroyed once it is collected. */
    private readonly finalizer: FinalizationRegistry<number>;
    /** Frees a climate tree once it is collected. */
    private readonly climates: FinalizationRegistry<number>;
    private readonly cells: FinalizationRegistry<number>;
    private readonly terrains: FinalizationRegistry<number>;
    private readonly surfaces: FinalizationRegistry<number>;
    /** What {@link walkTunnel} fills, kept for its next call. */
    private readonly tunnels = new Float64Array(MAX_TUNNELS * TUNNEL_FIELDS);
    private ellipsoids = new Float64Array(0);

    private constructor(bound: BoundNative<NativeSymbols>) {
        this.bound = bound;
        // A program's handle is registered negated, so one registry frees both kinds.
        this.climates = new FinalizationRegistry((handle) => bound.symbols.jwg_climate_destroy(handle));
        this.cells = new FinalizationRegistry((handle) => bound.symbols.jwg_cell_destroy(handle));
        this.terrains = new FinalizationRegistry((handle) => bound.symbols.jwg_terrain_destroy(handle));
        this.surfaces = new FinalizationRegistry((handle) => bound.symbols.jwg_surface_destroy(handle));
        this.finalizer = new FinalizationRegistry((handle) =>
            handle < 0 ? bound.symbols.jwg_program_destroy(-handle) : bound.symbols.jwg_stack_destroy(handle)
        );
    }

    /**
     * Loads the library and checks that it speaks this binding's interface.
     * @param path - The library's file; {@link locateLibrary} finds it when absent.
     * @returns The bound library.
     * @throws {NativeLibraryError} When there is no library, it does not load, or it speaks another
     *   interface. Every failure to load is one, so a caller can fall back on one `instanceof`.
     */
    public static load(path: string = locateLibrary()): NativeWorldgen {
        let bound: BoundNative<NativeSymbols>;
        try {
            bound = bindNative<NativeSymbols>(path, signatures);
        } catch (error: unknown) {
            // A runtime without an FFI already says what it needs.
            if (error instanceof NativeLibraryError) throw error;
            throw new NativeWorldgenErrors.LibraryDoesNotLoad(
                {
                    path,
                    platform: process.platform,
                    arch: process.arch,
                    value: error instanceof Error ? error.message : String(error)
                },
                { cause: error }
            );
        }
        const version = bound.symbols.jwg_abi_version();
        if (version !== ABI_VERSION) {
            bound.close();
            throw new NativeWorldgenErrors.LibraryInterfaceMismatch({ path, version, abiVersion: ABI_VERSION });
        }
        return new NativeWorldgen(bound);
    }

    /**
     * Registers an octave stack in native memory. Its values are `NoiseStack.get3`'s, bit for bit.
     * @param layers - The octaves, summed in this order.
     * @returns The stack.
     * @throws {NativeWorldgenErrors.InvalidPermutationTable} When a table has other than 256 entries.
     * @throws {NativeWorldgenErrors.StackNotCreated} When the library cannot allocate it.
     */
    public createStack(layers: readonly NativeNoiseLayer[]): NativeNoiseStack {
        const perms = new Uint8Array(layers.length * 256);
        const params = new Float64Array(layers.length * LAYER_PARAMS);
        layers.forEach((layer, index) => {
            if (layer.permutation.length !== 256) {
                throw new NativeWorldgenErrors.InvalidPermutationTable({
                    layer: index,
                    length: layer.permutation.length
                });
            }
            perms.set(Array.from(layer.permutation), index * 256);
            params.set(
                [layer.offsetX, layer.offsetY, layer.offsetZ, layer.frequency, layer.amplitude, layer.smearY ?? 0],
                index * LAYER_PARAMS
            );
        });
        const symbols = this.bound.symbols;
        const handle = symbols.jwg_stack_create(perms, params, layers.length);
        if (handle === 0) throw new NativeWorldgenErrors.StackNotCreated({ layers: layers.length });
        const stack = new NativeNoiseStack(symbols, handle, () => this.finalizer.unregister(stack));
        this.finalizer.register(stack, handle, stack);
        return stack;
    }

    /**
     * Registers a density program, which evaluates its tree in C one position at a time with the
     * same bits as the closures it was encoded from.
     * @param source - The encoded program.
     * @returns The program.
     * @throws {NativeWorldgenErrors.ProgramNotCreated} When a record names something out of
     *   range, or memory runs out.
     */
    public createProgram(source: NativeProgramSource): NativeDensityProgram {
        const stacks = Float64Array.from(source.stacks, (stack) => stack.nativeHandle);
        const symbols = this.bound.symbols;
        const handle = symbols.jwg_program_create(
            source.nodes,
            source.nodes.length / PROGRAM_WORDS,
            source.constants,
            source.constants.length,
            source.links,
            source.links.length,
            stacks,
            stacks.length,
            source.cacheSlots
        );
        if (handle === 0)
            throw new NativeWorldgenErrors.ProgramNotCreated({ nodes: source.nodes.length / PROGRAM_WORDS });
        const program = new NativeDensityProgram(symbols, handle, source.stacks, () =>
            this.finalizer.unregister(program)
        );
        this.finalizer.register(program, -handle, program);
        return program;
    }

    /**
     * Registers a climate search tree, which finds the nearest box in C with the same answer as the
     * TypeScript search, ties included.
     * @param source - The flattened tree.
     * @returns The tree.
     * @throws {NativeWorldgenErrors.ClimateTreeNotCreated} When a node names a child that does not
     *   exist, or memory runs out.
     */
    public createClimate(source: NativeClimateSource): NativeClimateSearch {
        const symbols = this.bound.symbols;
        const nodeCount = source.childCounts.length;
        const handle = symbols.jwg_climate_create(
            source.bounds,
            source.childStarts,
            source.childCounts,
            source.valueIndices,
            source.firstLeafRanks,
            nodeCount,
            source.children,
            source.children.length,
            source.maxDepth,
            source.exclusiveMaximum === true ? 1 : 0
        );
        if (handle === 0) throw new NativeWorldgenErrors.ClimateTreeNotCreated({ nodes: nodeCount });
        const search = new NativeClimateSearch(symbols, handle, () => this.climates.unregister(search));
        this.climates.register(search, handle, search);
        return search;
    }

    /**
     * Registers a cell program, which fills a whole interpolation cell in C with the same bits as
     * the TypeScript `CellProgram` it was laid out by.
     * @param source - The program's records.
     * @returns The program.
     * @throws {NativeWorldgenErrors.CellProgramNotCreated} When a record names something out of
     *   range or runs a TypeScript fallback, the cell holds more than 4096 values, or memory runs
     *   out.
     */
    public createCellProgram(source: NativeCellSource): NativeCellProgram {
        const symbols = this.bound.symbols;
        const nodeCount = source.nodes.length / CELL_WORDS;
        const handle = symbols.jwg_cell_create(
            source.nodes,
            nodeCount,
            source.constants,
            source.constants.length,
            source.cellCount,
            source.xz,
            source.y
        );
        if (handle === 0) throw new NativeWorldgenErrors.CellProgramNotCreated({ nodes: nodeCount });
        const program = new NativeCellProgram(symbols, handle, source.cellCount, source.xz * source.xz * source.y, () =>
            this.cells.unregister(program)
        );
        this.cells.register(program, handle, program);
        return program;
    }

    /**
     * Registers the terrain of one dimension, which fills a chunk in C with the same blocks, in the
     * same order, as `@jsprismarine/worldgen`'s `ChunkSampler`.
     * @param source - Its programs, height and fluids.
     * @returns The terrain, which keeps its programs alive.
     * @throws {NativeWorldgenErrors.TerrainNotCreated} When a program is missing or destroyed, the
     *   cells do not divide a chunk or the height evenly, a code is out of range, or memory runs out.
     */
    public createTerrain(source: NativeTerrainSource): NativeTerrain {
        const symbols = this.bound.symbols;
        const { cells, inputs, aquifer } = source;
        // The C reads a first program of 0 as no aquifer.
        const aquiferPrograms = aquifer?.programs.map((program) => program.nativeHandle) ?? [0];
        const aquiferFits =
            aquifer === undefined || (aquiferPrograms.length === AQUIFER_PROGRAMS && !aquiferPrograms.includes(0));
        const handle =
            inputs.length * 8 !== cells.cornerCount || !aquiferFits
                ? 0
                : symbols.jwg_terrain_create(
                      cells.nativeHandle,
                      Float64Array.from([...inputs.map((program) => program.nativeHandle), 0]),
                      Float64Array.from(aquiferPrograms),
                      Float64Array.from(aquifer?.seedLanes ?? [0]),
                      Int32Array.of(
                          source.minY,
                          source.height,
                          source.seaLevel,
                          source.defaultFluid,
                          source.defaultBlock
                      )
                  );
        if (handle === 0) throw new NativeWorldgenErrors.TerrainNotCreated();
        const terrain = new NativeTerrain(symbols, handle, source, () => this.terrains.unregister(terrain));
        this.terrains.register(terrain, handle, terrain);
        return terrain;
    }

    /**
     * Registers a material rule program for the surface pass, which runs a chunk's columns in C
     * with the same blocks as `@jsprismarine/worldgen`'s `MaterialRuleInterpreter`.
     * @param source - The program laid out for the C.
     * @returns The program, which keeps its density programs alive.
     * @throws {NativeWorldgenErrors.SurfaceNotCreated} When an op or record names something that
     *   does not exist, a vein's program is destroyed, or memory runs out.
     */
    public createSurface(source: NativeSurfaceSource): NativeSurface {
        const symbols = this.bound.symbols;
        const handle = symbols.jwg_surface_create(
            source.ops,
            source.ops.length / 3,
            source.conditions,
            source.conditions.length / NativeSurfaceLayout.conditionDoubles,
            source.biomeSets,
            source.biomeSets.length,
            source.biomeWords,
            source.veins,
            source.veins.length / NativeSurfaceLayout.veinDoubles,
            source.stateCount,
            source.zoomSeed[0],
            source.zoomSeed[1],
            source.emptyState ?? -1,
            source.floorIsOpening === false ? 0 : 1
        );
        if (handle === 0) throw new NativeWorldgenErrors.SurfaceNotCreated();
        const surface = new NativeSurface(symbols, handle, source.programs, () => this.surfaces.unregister(surface));
        this.surfaces.register(surface, handle, surface);
        return surface;
    }

    /**
     * The jitter bits of one biome lattice point, as Java's `BiomeManager` derives them.
     * @param seedHi - The zoom seed's high 32 bits, unsigned.
     * @param seedLo - The zoom seed's low 32 bits, unsigned.
     * @returns Bits 24 to 33 of the x, y and z offsets' generator steps, packed as
     *   `x | y << 10 | z << 20`.
     */
    public biomeJitter(seedHi: number, seedLo: number, x: number, y: number, z: number): number {
        return this.bound.symbols.jwg_biome_jitter(seedHi, seedLo, x, y, z);
    }

    /**
     * Walks one tunnel of a cave and the branches it splits into, with the ellipsoids
     * `@jsprismarine/worldgen`'s own walk records.
     * @param sines - Java's sine table, all 65,536 entries of it.
     * @param rounds - Whether an angle reads the entry nearest to it, as in 26.4, rather than the one below.
     * @returns The tunnel, then its branches. Their ellipsoids lie in memory the next call reuses.
     * @throws {NativeWorldgenErrors.BufferTooSmall} When the table has fewer entries.
     */
    public walkTunnel(start: NativeTunnelStart, sines: Float32Array, rounds: boolean): NativeTunnel[] {
        requireLength('sines', sines, SINE_STEPS);
        // One tunnel or two branches open at most one ellipsoid each at a step.
        const room = start.distance * 2 * ELLIPSOID_FIELDS;
        if (this.ellipsoids.length < room) this.ellipsoids = new Float64Array(room);
        const { ellipsoids, tunnels } = this;
        const count = this.bound.symbols.jwg_tunnel_walk(
            Number(BigInt.asUintN(48, start.seed)),
            start.x,
            start.y,
            start.z,
            start.horizontalRadiusMultiplier,
            start.verticalRadiusMultiplier,
            start.thickness,
            start.horizontalRotation,
            start.verticalRotation,
            start.distance,
            start.yScale,
            sines,
            rounds ? 1 : 0,
            ellipsoids,
            tunnels
        );
        const walked: NativeTunnel[] = [];
        let first = 0;
        for (let at = 0; at < count * TUNNEL_FIELDS; at += TUNNEL_FIELDS) {
            const end = tunnels[at + 1]! * ELLIPSOID_FIELDS;
            walked.push({ thickness: tunnels[at]!, ellipsoids: ellipsoids.subarray(first, end) });
            first = end;
        }
        return walked;
    }

    /** Unloads the library. Destroy its stacks first. */
    public close(): void {
        this.bound.close();
    }
}

/** Refuses an array with fewer values than the C reads or writes. */
const requireLength = (buffer: string, { length }: ArrayLike<number>, needed: number): void => {
    if (length < needed) throw new NativeWorldgenErrors.BufferTooSmall({ buffer, length, needed });
};

/** Whether the first `aLength` and `bLength` elements of two views share any byte. */
const overlaps = (a: Float64Array, aLength: number, b: Float64Array, bLength: number): boolean => {
    if (a.buffer !== b.buffer) return false;
    const aStart = a.byteOffset;
    const bStart = b.byteOffset;
    return aStart < bStart + bLength * 8 && bStart < aStart + aLength * 8;
};

/** An octave stack in native memory, made by {@link NativeWorldgen.createStack}. */
export class NativeNoiseStack {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createStack}.
     * @internal
     */
    public constructor(symbols: NativeSymbols, handle: number, forget: () => void) {
        this.symbols = symbols;
        this.handle = handle;
        this.forget = forget;
    }

    /**
     * The stack's value at one position.
     * @returns The sum of the octaves, rounded to single precision as `NoiseStack.get3` rounds it.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     */
    public get3(x: number, y: number, z: number): number {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        return this.symbols.jwg_stack_get3(this.handle, x, y, z);
    }

    /**
     * Fills `out[i]` with the value at `xyz[3i]`, `xyz[3i + 1]`, `xyz[3i + 2]`, in one call. The
     * two may be views of the same memory.
     * @param xyz - The positions, three coordinates each.
     * @param out - Where the values go; positions beyond its length are not sampled.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     */
    public fill(xyz: Float64Array, out: Float64Array): void {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        const count = Math.min(Math.floor(xyz.length / 3), out.length);
        // The library writes each value before it reads the next position, so output that shares
        // memory with the positions would overwrite them; such positions are copied first.
        const positions = overlaps(xyz, count * 3, out, count) ? xyz.slice(0, count * 3) : xyz;
        this.symbols.jwg_stack_fill(this.handle, positions, out, count);
    }

    /**
     * The stack's handle, for a native program that samples it. It stays valid until
     * {@link destroy}, so keep this stack alive while a program names it.
     */
    public get nativeHandle(): number {
        return this.handle;
    }

    /** Frees the stack's native memory. Later calls throw. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_stack_destroy(this.handle);
        this.handle = 0;
    }
}

/** A density program in native memory, made by {@link NativeWorldgen.createProgram}. */
export class NativeDensityProgram {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    /** The stacks the program samples, held so they live as long as it does. */
    public readonly stacks: readonly NativeNoiseStack[];
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createProgram}.
     * @internal
     */
    public constructor(
        symbols: NativeSymbols,
        handle: number,
        stacks: readonly NativeNoiseStack[],
        forget: () => void
    ) {
        this.symbols = symbols;
        this.handle = handle;
        this.stacks = stacks;
        this.forget = forget;
    }

    /**
     * The program's value at one position.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     */
    public eval(x: number, y: number, z: number): number {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        return this.symbols.jwg_program_eval(this.handle, x, y, z);
    }

    /**
     * The program's handle, for native code that runs it. It stays valid until {@link destroy},
     * so keep this program alive while that code names it; 0 after.
     */
    public get nativeHandle(): number {
        return this.handle;
    }

    /** Frees the program's native memory. Later calls throw. Its stacks stay alive. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_program_destroy(this.handle);
        this.handle = 0;
    }
}

/** A cell program in native memory, made by {@link NativeWorldgen.createCellProgram}. */
export class NativeCellProgram {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    /** How many corner values a fill reads: eight per interpolated cell. */
    public readonly cornerCount: number;
    /** How many values a fill writes: one per block of the cell. */
    public readonly size: number;
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createCellProgram}.
     * @internal
     */
    public constructor(symbols: NativeSymbols, handle: number, cellCount: number, size: number, forget: () => void) {
        this.symbols = symbols;
        this.handle = handle;
        this.cornerCount = cellCount * 8;
        this.size = size;
        this.forget = forget;
    }

    /**
     * Fills `out` with the tree's value at every block of one cell, x-major, then z, then y. Hook
     * records take their neutral constant, so call it only for a context with no hook set.
     * @param corners - {@link cornerCount} values: each interpolated cell's eight corners in turn.
     * @param out - At least {@link size} values.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     * @throws {NativeWorldgenErrors.CellBufferTooSmall} When a buffer is shorter than the fill.
     */
    public fill(corners: Float64Array, out: Float64Array): void {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        if (corners.length < this.cornerCount || out.length < this.size) {
            throw new NativeWorldgenErrors.CellBufferTooSmall({
                corners: corners.length,
                cornerCount: this.cornerCount,
                out: out.length,
                size: this.size
            });
        }
        this.symbols.jwg_cell_fill(this.handle, corners, out);
    }

    /**
     * The program's handle, for native code that runs it. It stays valid until {@link destroy},
     * so keep this program alive while that code names it; 0 after.
     */
    public get nativeHandle(): number {
        return this.handle;
    }

    /** Frees the program's native memory. Later calls throw. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_cell_destroy(this.handle);
        this.handle = 0;
    }
}

/** One dimension's terrain in native memory, made by {@link NativeWorldgen.createTerrain}. */
export class NativeTerrain {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    /** What the terrain was made from, held so its programs live as long as it does. */
    public readonly source: NativeTerrainSource;
    private readonly frame = new Int32Array(6);
    private readonly tops = new Int32Array(CHUNK_COLUMNS);
    private readonly report = new Int32Array(TERRAIN_REPORT.words);
    private blocks = new Uint16Array(0);
    private ticks = new Int32Array(0);
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createTerrain}.
     * @internal
     */
    public constructor(symbols: NativeSymbols, handle: number, source: NativeTerrainSource, forget: () => void) {
        this.symbols = symbols;
        this.handle = handle;
        this.source = source;
        this.forget = forget;
    }

    /**
     * Fills one chunk's terrain, with every hook but the beardifier at its neutral value.
     * @param minX - The chunk's lowest block x, and `minZ` its lowest block z.
     * @param minY - The lowest y to write, and `height` how many rows from there.
     * @param beard - What the beardifier gives the chunk's blocks, or undefined for 0 everywhere.
     * @returns The chunk's blocks, valid until the next fill.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     * @throws {NativeWorldgenErrors.BeardTooSmall} When the beard has fewer values than its rows need.
     */
    public fill(
        minX: number,
        minZ: number,
        minY: number,
        height: number,
        beard: NativeBeard | undefined
    ): NativeTerrainBlocks {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        const rows = beard?.sizeY ?? 0;
        if (beard !== undefined && beard.values.length < rows * CHUNK_COLUMNS) {
            throw new NativeWorldgenErrors.BeardTooSmall({ values: beard.values.length, rows });
        }
        if (this.blocks.length !== height * CHUNK_COLUMNS) {
            this.blocks = new Uint16Array(height * CHUNK_COLUMNS);
            this.ticks = new Int32Array(height * CHUNK_COLUMNS);
        }
        this.frame.set([minX, minZ, minY, height, beard?.minY ?? 0, rows]);
        const { blocks, tops, ticks, report } = this;
        const tickCount = this.symbols.jwg_terrain_fill(
            this.handle,
            this.frame,
            beard === undefined || rows === 0 ? NO_BEARD : beard.values,
            blocks,
            tops,
            ticks,
            report
        );
        const codesEnd = TERRAIN_REPORT.codes + report[TERRAIN_REPORT.codeCount]!;
        return {
            codes: Array.from(report.subarray(TERRAIN_REPORT.codes, codesEnd)),
            blocks,
            tops,
            ticks: ticks.subarray(0, tickCount),
            filledCells: report[TERRAIN_REPORT.filled]!,
            solidCells: report[TERRAIN_REPORT.solid]!,
            openCells: report[TERRAIN_REPORT.open]!
        };
    }

    /** Frees the terrain's native memory. Later calls throw. Its programs stay alive. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_terrain_destroy(this.handle);
        this.handle = 0;
    }
}

/** A surface pass program in native memory, made by {@link NativeWorldgen.createSurface}. */
export class NativeSurface {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    /** The density programs its veins run, held so they live as long as it does. */
    public readonly programs: readonly NativeDensityProgram[];
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createSurface}.
     * @internal
     */
    public constructor(
        symbols: NativeSymbols,
        handle: number,
        programs: readonly NativeDensityProgram[],
        forget: () => void
    ) {
        this.symbols = symbols;
        this.handle = handle;
        this.programs = programs;
        this.forget = forget;
    }

    /**
     * Runs the surface pass over one chunk, in the chunk's own `slots`; `jwg_surface_chunk` in the C
     * header lays out each buffer.
     * @returns How many blocks it handed back.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     * @throws {NativeWorldgenErrors.BufferTooSmall} When `slots` ends before the chunk's last column.
     */
    public chunk(
        frame: Int32Array,
        columns: Float64Array,
        slots: Uint16Array,
        categories: Uint8Array,
        states: Int32Array,
        biomes: Int32Array,
        verdicts: Uint8Array,
        spans: Int32Array,
        handed: Int32Array
    ): number {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        // The one buffer the caller does not make itself: a chunk lends its own.
        requireLength('slots', slots, CHUNK_COLUMNS * frame[3]!);
        return this.symbols.jwg_surface_chunk(
            this.handle,
            frame,
            columns,
            slots,
            categories,
            states,
            biomes,
            verdicts,
            spans,
            handed
        );
    }

    /** Frees the program's native memory. Later calls throw. Its density programs stay alive. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_surface_destroy(this.handle);
        this.handle = 0;
    }
}

/** A climate search tree in native memory, made by {@link NativeWorldgen.createClimate}. */
export class NativeClimateSearch {
    private readonly symbols: NativeSymbols;
    private readonly forget: () => void;
    private handle: number;

    /**
     * Use {@link NativeWorldgen.createClimate}.
     * @internal
     */
    public constructor(symbols: NativeSymbols, handle: number, forget: () => void) {
        this.symbols = symbols;
        this.handle = handle;
        this.forget = forget;
    }

    /**
     * The leaf nearest a quantized climate target.
     * @param candidate - The leaf the previous search returned, or -1.
     * @returns The leaf's node index, or -1 when the tree yields none.
     * @throws {NativeWorldgenErrors.StackDestroyed} After {@link destroy}.
     */
    public find(
        candidate: number,
        temperature: number,
        humidity: number,
        continentalness: number,
        erosion: number,
        depth: number,
        weirdness: number
    ): number {
        if (this.handle === 0) throw new NativeWorldgenErrors.StackDestroyed();
        return this.symbols.jwg_climate_find(
            this.handle,
            candidate,
            temperature,
            humidity,
            continentalness,
            erosion,
            depth,
            weirdness
        );
    }

    /** Frees the tree's native memory. Later calls throw. */
    public destroy(): void {
        if (this.handle === 0) return;
        this.forget();
        this.symbols.jwg_climate_destroy(this.handle);
        this.handle = 0;
    }
}
