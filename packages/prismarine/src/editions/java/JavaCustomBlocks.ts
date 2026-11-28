/**
 * Custom blocks as a Java client sees them: each custom block state is sent as a state of a
 * vanilla block it borrows for good, which the converted resource pack draws as the custom block,
 * a cube over its faces' textures or its own geometry. A state that collides borrows a note block,
 * a full cube, and one that does not a tripwire, which has nothing to collide with; when its pool
 * runs out it takes the other. The real blocks of each are sent with the values the pack leaves
 * vanilla (`BORROWED_BLOCKS`), which their vanilla models never read.
 */
import {
    geometryComponent,
    lightEmission,
    materialInstancesComponent,
    transformation
} from '@jsprismarine/blocks/components';
import type { BlockType } from '@jsprismarine/blocks';
import { collisionShapeOf } from '@jsprismarine/blocks/geometry';
import type { BorrowedBlockPool } from '@jsprismarine/java-packs/borrowedBlocks';
import { BORROWED_BLOCKS, propertiesOf, variantSpelling } from '@jsprismarine/java-packs/borrowedBlocks';
import type { JavaBorrowedBlock, JavaCustomBlockState } from '@jsprismarine/java-packs/convert';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { isRecord } from '../../utils/isRecord';
import type { JavaContentAssignments } from './JavaContentAssignments';

/** A borrowed state as the assignments spell it: the block, then its variant in brackets. */
const borrowedKey = (block: string, variant: string): string => `${block}[${variant}]`;

/** The block and the variant a borrowed state's key spells. */
const borrowedOf = (key: string): { readonly block: string; readonly variant: string } => ({
    block: key.slice(0, key.indexOf('[')),
    variant: key.slice(key.indexOf('[') + 1, -1)
});

/** Whether a state is a real block's, with every value the pool fixes. */
const isReal = (pool: BorrowedBlockPool, properties: Readonly<Record<string, string>>): boolean =>
    Object.entries(pool.real).every(([name, value]) => properties[name] === value);

/**
 * Every state of a borrowed block but the real blocks', in id order, which is the order they are
 * lent.
 * @param pool - The borrowed block.
 */
export const borrowedPoolOf = (pool: BorrowedBlockPool): string[] => {
    const lent: string[] = [];
    for (let id = 0; id < BLOCK_STATES.size; id++) {
        const state = BLOCK_STATES.stateOf(id);
        if (state?.name !== pool.block || isReal(pool, state.properties)) continue;
        lent.push(borrowedKey(pool.block, variantSpelling(state.properties)));
    }
    return lent;
};

/** A custom block state as the content holds it, with what the Java view reads of it. */
export interface BedrockBlockState {
    readonly identifier: string;
    /** Its state values, which name it. */
    readonly values: Readonly<Record<string, string | number | boolean>>;
    /** Its network runtime id, which the world's chunks hold. */
    readonly runtimeId: number;
    /** The model the client draws: absent or `minecraft:geometry.full_block` for a cube. */
    readonly geometry: string | undefined;
    /** Its material instances, by face name or `*`: a texture short name or another instance's name. */
    readonly materials: ReadonlyMap<string, { readonly texture: string } | string>;
    /** Whether anything collides with it, which picks the pool it borrows from; true when absent. */
    readonly collides?: boolean;
    /** The light it gives, 0 to 15; none when absent. */
    readonly light?: number;
    /** The geometry's bones it hides. */
    readonly hiddenBones?: readonly string[];
    /** The rotation its `minecraft:transformation` turns it by, in degrees. */
    readonly rotation?: readonly [number, number, number];
    /** Where that rotation turns about, from the block's center, in blocks. */
    readonly rotationPivot?: readonly [number, number, number];
}

/** The custom state's key in the assignments: its identifier and its values in name order. */
export const blockStateKey = ({ identifier, values }: Pick<BedrockBlockState, 'identifier' | 'values'>): string =>
    `${identifier}[${Object.keys(values)
        .sort()
        .map((name) => `${name}=${String(values[name])}`)
        .join(',')}]`;

/** Whether a geometry is the plain cube, which needs none of its own. */
const isFullCube = (geometry: string | undefined): boolean =>
    geometry === undefined || geometry === 'minecraft:geometry.full_block';

/**
 * Each material instance's texture short name, following an instance that names another, as
 * Bedrock resolves them: by the instance's name, with `*` for the rest.
 */
const materialTextures = (materials: BedrockBlockState['materials']): Record<string, string> => {
    const resolved: Record<string, string> = {};
    for (const name of [...materials.keys()].sort()) {
        const seen = new Set<string>();
        let instance = materials.get(name);
        while (typeof instance === 'string' && !seen.has(instance)) {
            seen.add(instance);
            instance = materials.get(instance) ?? materials.get('*');
        }
        if (typeof instance === 'object') resolved[name] = instance.texture;
    }
    return resolved;
};

/** A Java resource location's path characters. */
const resourcePath = (value: string): string => value.toLowerCase().replace(/[^a-z0-9/._-]/g, '_');

/** The block model a custom block's identifier asks for: `<namespace>:block/<path>`. */
const blockModelKey = (identifier: string): string => {
    const colon = identifier.indexOf(':');
    return colon === -1
        ? `minecraft:block/${resourcePath(identifier)}`
        : `${resourcePath(identifier.slice(0, colon))}:block/${resourcePath(identifier.slice(colon + 1))}`;
};

/** Whether a rotation turns at all. */
const turns = (rotation: readonly number[] | undefined): rotation is readonly [number, number, number] =>
    rotation !== undefined && rotation.some((angle) => angle !== 0);

/** The content's custom block states, each with the borrowed state it is sent as. */
export class JavaCustomBlocks {
    /** Each custom state's Java state id, by its network runtime id. */
    private readonly javaIds = new Map<number, number>();
    /** The states each borrowed block draws, by block. */
    private readonly drawn = new Map<string, JavaCustomBlockState[]>();
    /** The block model each custom block's first drawn state uses, by identifier, for its item. */
    private readonly firstModels = new Map<string, string>();
    /** How many custom states found no borrowed state, which then take their substitutes. */
    private unplaced = 0;
    private readonly pools = BORROWED_BLOCKS.map((pool) => ({ pool, states: borrowedPoolOf(pool) }));

    /** @param assignments - The assignments, which a new custom block state is added to. */
    public constructor(private readonly assignments: JavaContentAssignments) {}

    /**
     * Gives every custom block state the content has a borrowed state, keeping the ones it already
     * has, and writes the file when any was new: from the pool of its shape, or the other one when
     * that is full. A state no pool has room for keeps the substitute the block translation gives it.
     * So does a state that gives light: a Java client lights the world from the states it is sent,
     * and no borrowed state gives any, where its substitute, Java's `minecraft:light`, does.
     * @param states - The content's custom block states.
     */
    public async update(states: Iterable<BedrockBlockState>): Promise<void> {
        this.javaIds.clear();
        this.drawn.clear();
        this.firstModels.clear();
        this.unplaced = 0;
        // One model per distinct look of a block, named after the block, then numbered.
        const modelsByLook = new Map<string, string>();
        const modelCounts = new Map<string, number>();
        const sorted = [...states].sort((a, b) => (blockStateKey(a) < blockStateKey(b) ? -1 : 1));
        for (const state of sorted) {
            if ((state.light ?? 0) > 0) continue;
            const key = blockStateKey(state);
            const collides = state.collides ?? true;
            const order = [
                ...this.pools.filter(({ pool }) => pool.collides === collides),
                ...this.pools.filter(({ pool }) => pool.collides !== collides)
            ];
            let borrowed: string | undefined;
            for (const { states: pool } of order) {
                borrowed = this.assignments.assignBlock(key, pool);
                if (borrowed !== undefined) break;
            }
            if (borrowed === undefined) {
                this.unplaced++;
                continue;
            }
            const { block, variant } = borrowedOf(borrowed);
            const javaId = BLOCK_STATES.idOf(block, propertiesOf(variant));
            if (javaId === undefined) continue;
            this.javaIds.set(state.runtimeId, javaId);
            const look: Omit<JavaCustomBlockState, 'variant' | 'model'> = {
                materials: materialTextures(state.materials),
                ...(isFullCube(state.geometry) ? {} : { geometry: state.geometry }),
                ...(state.hiddenBones === undefined || state.hiddenBones.length === 0
                    ? {}
                    : { hiddenBones: [...state.hiddenBones].sort() }),
                ...(turns(state.rotation) ? { rotation: state.rotation } : {}),
                ...(turns(state.rotation) && turns(state.rotationPivot) ? { rotationPivot: state.rotationPivot } : {})
            };
            const lookKey = `${state.identifier} ${JSON.stringify(look)}`;
            let model = modelsByLook.get(lookKey);
            if (model === undefined) {
                const base = blockModelKey(state.identifier);
                const count = (modelCounts.get(base) ?? 0) + 1;
                modelCounts.set(base, count);
                model = count === 1 ? base : `${base}_${count}`;
                modelsByLook.set(lookKey, model);
            }
            if (!this.firstModels.has(state.identifier)) this.firstModels.set(state.identifier, model);
            const drawn = this.drawn.get(block) ?? [];
            drawn.push({ variant, model, ...look });
            this.drawn.set(block, drawn);
        }
        await this.assignments.save();
    }

    /** The Java state a custom block state is sent as, or undefined for one that borrows none. */
    public javaStateOf(runtimeId: number): number | undefined {
        return this.javaIds.get(runtimeId);
    }

    /** The block model a custom block draws with, for its item, or undefined for one never drawn. */
    public blockModelOf(identifier: string): string | undefined {
        return this.firstModels.get(identifier);
    }

    /** How many custom states the last update found no borrowed state for. */
    public get unplacedStates(): number {
        return this.unplaced;
    }

    /** The borrowed blocks the converted pack draws, only those a custom state borrows, by block. */
    public borrowedBlocks(): readonly JavaBorrowedBlock[] {
        return [...this.drawn].sort(([a], [b]) => (a < b ? -1 : 1)).map(([block, states]) => ({ block, states }));
    }
}

/**
 * Every custom block state the content has: the states of each block outside the `minecraft`
 * namespace that the world's runtime ids name, with their geometry and material instances.
 * @param types - The content's block types.
 */
export const customBlockStatesOf = function* (types: Iterable<BlockType>): Generator<BedrockBlockState> {
    for (const type of types) {
        if (type.identifier.startsWith('minecraft:')) continue;
        for (const state of type.states) {
            const runtimeId = BlockRuntimeIds.tryGetByState(type.identifier, state.values);
            if (runtimeId === null) continue;
            const geometry = state.content.params(geometryComponent);
            const materials = new Map<string, { readonly texture: string } | string>();
            for (const [face, instance] of Object.entries(state.content.params(materialInstancesComponent) ?? {})) {
                if (typeof instance === 'string') materials.set(face, instance);
                else if (isRecord(instance) && typeof instance.texture === 'string')
                    materials.set(face, { texture: instance.texture });
            }
            const turn = state.content.params(transformation);
            const hiddenBones =
                geometry === undefined || typeof geometry === 'string'
                    ? []
                    : Object.entries(geometry.boneVisibility)
                          .filter(([, visible]) => visible === false || visible === 'false' || visible === 0)
                          .map(([bone]) => bone);
            yield {
                identifier: type.identifier,
                values: state.values,
                runtimeId,
                geometry: typeof geometry === 'string' ? geometry : geometry?.identifier,
                materials,
                // As the server collides: no boxes, or only boxes of no size, collide with nothing.
                collides: collisionShapeOf(state).length > 0,
                light: state.content.params(lightEmission) ?? 0,
                hiddenBones,
                ...(turn === undefined ? {} : { rotation: turn.rotation, rotationPivot: turn.rotationPivot })
            };
        }
    }
};
