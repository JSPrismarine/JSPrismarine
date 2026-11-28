/**
 * Custom blocks as a Java client sees them: each full-cube custom block state is sent as a spare
 * `minecraft:note_block` state it borrows for good, which the converted resource pack draws as a
 * cube over the block's face textures. Every real note block is sent as the one note block state
 * the pack leaves vanilla; all 1350 states draw the same vanilla model, and a note block's sound
 * and particles come from the server's block events rather than its state.
 */
import { geometryComponent, materialInstancesComponent } from '@jsprismarine/blocks/components';
import type { BlockType } from '@jsprismarine/blocks';
import type { CubeFace, JavaBorrowedBlock, JavaCustomBlockState } from '@jsprismarine/java-packs/convert';
import { BLOCK_STATES } from '@jsprismarine/protocol/java/versions/newest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { isRecord } from '../../utils/isRecord';
import type { JavaContentAssignments } from './JavaContentAssignments';

/** The vanilla block full-cube custom blocks borrow states of. */
export const NOTE_BLOCK = 'minecraft:note_block';

/** The note block state every real note block is sent as, whose vanilla model the pack keeps. */
export const REAL_NOTE_BLOCK_VARIANT = 'instrument=harp,note=0,powered=false';

/** A borrowed state as the assignments spell it: the block, then its variant in brackets. */
const borrowedKey = (block: string, variant: string): string => `${block}[${variant}]`;

/** The variant a borrowed state's key spells. */
const variantOf = (key: string): string => key.slice(key.indexOf('[') + 1, -1);

/** A block state's properties as a blockstates variant spells them: by name, as vanilla's files do. */
const variantSpelling = (properties: Readonly<Record<string, string>>): string =>
    Object.keys(properties)
        .sort()
        .map((name) => `${name}=${properties[name]}`)
        .join(',');

/** Every note block state but the real blocks', in id order, which is the order they are lent. */
export const noteBlockPool = (): string[] => {
    const pool: string[] = [];
    for (let id = 0; id < BLOCK_STATES.size; id++) {
        const state = BLOCK_STATES.stateOf(id);
        if (state?.name !== NOTE_BLOCK) continue;
        const variant = variantSpelling(state.properties);
        if (variant !== REAL_NOTE_BLOCK_VARIANT) pool.push(borrowedKey(NOTE_BLOCK, variant));
    }
    return pool;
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
}

/** The custom state's key in the assignments: its identifier and its values in name order. */
export const blockStateKey = ({ identifier, values }: Pick<BedrockBlockState, 'identifier' | 'values'>): string =>
    `${identifier}[${Object.keys(values)
        .sort()
        .map((name) => `${name}=${String(values[name])}`)
        .join(',')}]`;

/** Whether the state draws as a full cube, which the note block pool fits. */
const isFullCube = (geometry: string | undefined): boolean =>
    geometry === undefined || geometry === 'minecraft:geometry.full_block';

/**
 * A face's texture short name: the face's own instance, or `*`'s, following an instance that names
 * another, as Bedrock resolves them.
 */
const faceTexture = (materials: BedrockBlockState['materials'], face: CubeFace): string => {
    const seen = new Set<string>();
    let instance = materials.get(face) ?? materials.get('*');
    while (typeof instance === 'string' && !seen.has(instance)) {
        seen.add(instance);
        instance = materials.get(instance);
    }
    return typeof instance === 'object' ? instance.texture : '';
};

/** The textures of a cube's faces. */
const cubeTextures = (materials: BedrockBlockState['materials']): Record<CubeFace, string> => ({
    up: faceTexture(materials, 'up'),
    down: faceTexture(materials, 'down'),
    north: faceTexture(materials, 'north'),
    south: faceTexture(materials, 'south'),
    east: faceTexture(materials, 'east'),
    west: faceTexture(materials, 'west')
});

/** A variant's properties, by name. */
const propertiesOf = (variant: string): Record<string, string> => {
    const properties: Record<string, string> = {};
    for (const pair of variant.split(',')) {
        const equals = pair.indexOf('=');
        properties[pair.slice(0, equals)] = pair.slice(equals + 1);
    }
    return properties;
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

/** The content's custom block states, each with the borrowed state it is sent as. */
export class JavaCustomBlocks {
    /** Each custom state's Java state id, by its network runtime id. */
    private readonly javaIds = new Map<number, number>();
    private readonly drawn: JavaCustomBlockState[] = [];
    /** The block model each custom block's first drawn state uses, by identifier, for its item. */
    private readonly firstModels = new Map<string, string>();
    /** How many custom states found no borrowed state, which then take their substitutes. */
    private unplaced = 0;
    private readonly pool = noteBlockPool();

    /** @param assignments - The assignments, which a new custom block state is added to. */
    public constructor(private readonly assignments: JavaContentAssignments) {}

    /**
     * Gives every full-cube custom block state the content has a borrowed state, keeping the ones
     * it already has, and writes the file when any was new. A state of another shape, or one that
     * finds the pool empty, keeps the substitute the block translation gives it.
     * @param states - The content's custom block states.
     */
    public async update(states: Iterable<BedrockBlockState>): Promise<void> {
        this.javaIds.clear();
        this.drawn.length = 0;
        this.firstModels.clear();
        this.unplaced = 0;
        // One model per distinct look of a block, named after the block, then numbered.
        const modelsByLook = new Map<string, string>();
        const modelCounts = new Map<string, number>();
        const sorted = [...states].sort((a, b) => (blockStateKey(a) < blockStateKey(b) ? -1 : 1));
        for (const state of sorted) {
            if (!isFullCube(state.geometry)) continue;
            const borrowed = this.assignments.assignBlock(blockStateKey(state), this.pool);
            if (borrowed === undefined) {
                this.unplaced++;
                continue;
            }
            const variant = variantOf(borrowed);
            const javaId = BLOCK_STATES.idOf(NOTE_BLOCK, propertiesOf(variant));
            if (javaId === undefined) continue;
            this.javaIds.set(state.runtimeId, javaId);
            const textures = cubeTextures(state.materials);
            const look = `${state.identifier} ${JSON.stringify(textures)}`;
            let model = modelsByLook.get(look);
            if (model === undefined) {
                const base = blockModelKey(state.identifier);
                const count = (modelCounts.get(base) ?? 0) + 1;
                modelCounts.set(base, count);
                model = count === 1 ? base : `${base}_${count}`;
                modelsByLook.set(look, model);
            }
            if (!this.firstModels.has(state.identifier)) this.firstModels.set(state.identifier, model);
            this.drawn.push({ variant, model, textures });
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

    /** The borrowed blocks the converted pack draws, none when no custom state borrows one. */
    public borrowedBlocks(): readonly JavaBorrowedBlock[] {
        return this.drawn.length === 0
            ? []
            : [
                  {
                      block: NOTE_BLOCK,
                      vanilla: REAL_NOTE_BLOCK_VARIANT,
                      vanillaModel: 'minecraft:block/note_block',
                      states: this.drawn
                  }
              ];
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
            yield {
                identifier: type.identifier,
                values: state.values,
                runtimeId,
                geometry: typeof geometry === 'string' ? geometry : geometry?.identifier,
                materials
            };
        }
    }
};
