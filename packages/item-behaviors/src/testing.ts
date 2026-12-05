/**
 * A typed {@link WorldActions} double.
 *
 * It is shipped rather than kept in the test folder because the seam is the
 * package's whole interface to the world: anything that writes an item
 * behavior, here or in a plugin, tests it against this and not against a
 * server. Every query is a plain value a test can set, every action lands in
 * an ordered log, and `random` is a fixed sequence so an Unbreaking roll or a
 * chick hatch is reproducible.
 */
import type { ItemSource } from '@jsprismarine/items';

import type {
    AmmoStack,
    BlockFace,
    BlockPlacement,
    EffectApplication,
    BlockPosition,
    BlockReference,
    EnvironmentState,
    HolderSet,
    ItemWorldAction,
    ItemWorldActionKind,
    ItemWorldActionOf,
    SourceState,
    ViewHit,
    WorldActions
} from './world';

/** How to key a block position in the double's own maps. */
const key = (position: BlockPosition): string => `${position.x},${position.y},${position.z}`;

/** Everything {@link createTestWorld} lets a test set up front. */
export interface TestWorldOptions {
    /** The blocks that exist, keyed by position. */
    readonly blocks?: readonly BlockReference[];
    /** Block hardness, keyed by block identifier; anything absent is 1.5. */
    readonly hardness?: Readonly<Record<string, number>>;
    /** Fields to override on the default source state. */
    readonly state?: Partial<SourceState>;
    /** Fields to override on the default environment. */
    readonly environment?: Partial<EnvironmentState>;
    /** The entity a use lands on, which makes `targetOf` answer. */
    readonly target?: ItemSource;
    /** Whether the user's mount takes a boost, which makes `boostMount` answer; absent leaves it out. */
    readonly boosts?: boolean;
    /** Tag membership, keyed by tag name without the leading `#`. */
    readonly tags?: Readonly<Record<string, readonly string[]>>;
    /** What `transform` answers, keyed by `<transformer>|<block identifier>`. */
    readonly transforms?: Readonly<Record<string, BlockPlacement>>;
    /** The numbers `random` hands out in order, repeating the last one. */
    readonly randoms?: readonly number[];
    /** What `effectsOf` answers, keyed by potion identifier. */
    readonly potions?: Readonly<Record<string, readonly EffectApplication[]>>;
    /** What `instrumentSound` answers, keyed by instrument identifier. */
    readonly instruments?: Readonly<Record<string, string>>;
    /** What `locate` answers, keyed by structure tag; a tag absent here has nothing in range. */
    readonly structures?: Readonly<Record<string, BlockPosition>>;
    /** Whether the host accepts an end crystal on one base block. */
    readonly placeEndCrystal?: (base: BlockPosition) => boolean;
    /** Whether the host tied any of a player's leashed mobs to a fence. */
    readonly tieLeashes?: (source: ItemSource, fence: BlockPosition) => boolean;
    /** Whether the host hangs a painting against one face of a block. */
    readonly hangPainting?: (position: BlockPosition, face: BlockFace) => boolean;
    /** The action kinds `supports` says no to; everything else is performed. */
    readonly unsupported?: readonly ItemWorldActionKind[];
    /** Whether a block takes bone meal; every block does when this is left out. */
    readonly fertilize?: (block: BlockReference) => boolean;
    /**
     * The ammo the source carries, one identifier per item, which makes `takeAmmo` answer: a
     * creative source draws a plain arrow when it carries none. Absent leaves `takeAmmo` out.
     */
    readonly ammo?: readonly (string | AmmoStack)[];
    /**
     * Where the source's view meets a block, which makes `viewHit` answer, whatever the fluid
     * setting: `null` for a view that meets nothing in reach. Absent leaves `viewHit` out.
     */
    readonly viewHit?: ViewHit | null;
    /** Whether the source's eyes are inside an entity, which makes `eyesInEntity` answer. */
    readonly eyesInEntity?: boolean;
    /** Whether an entity fits at a position, which makes `entityFits` answer. */
    readonly entityFits?: (identifier: string, position: BlockPosition) => boolean;
    /** Whether a target takes what is put on it, which makes `equipOnTarget` answer. */
    readonly equipOnTarget?: boolean;
}

/** The double, which is a {@link WorldActions} plus the log and a few setters. */
export interface TestWorld extends WorldActions {
    /** Every action performed, in order. */
    readonly actions: readonly ItemWorldAction[];
    /** Every block bone meal was used on, in order, target or not. */
    readonly fertilized: readonly BlockReference[];
    /** The actions of one kind, already narrowed to that variant. */
    performed<K extends ItemWorldActionKind>(kind: K): readonly ItemWorldActionOf<K>[];
    /** Whether an action of the kind was performed. */
    did(kind: ItemWorldActionKind): boolean;
    /** Changes the source state mid-test, for a second hook call. */
    setState(state: Partial<SourceState>): void;
    /** Puts a block in the world mid-test. */
    setBlock(block: BlockReference): void;
    /** Sets the entity `targetOf` answers with. */
    setTarget(target: ItemSource | undefined): void;
    /** Empties the action log. */
    clear(): void;
}

const DEFAULT_STATE: SourceState = {
    position: { x: 0, y: 64, z: 0 },
    creative: false,
    onGround: true,
    eyeInWater: false,
    gliding: false,
    inWaterOrRain: false,
    fallDistance: 0,
    effects: [],
    cooldownGroups: [],
    foodLevel: 20
};

const DEFAULT_ENVIRONMENT: EnvironmentState = {
    dimension: 'minecraft:overworld',
    timeOfDay: 0,
    spawnPosition: { x: 0, y: 64, z: 0 }
};

/**
 * Builds a {@link WorldActions} double.
 *
 * @param options - The answers the queries give before anything runs.
 */
export const createTestWorld = (options: TestWorldOptions = {}): TestWorld => {
    const actions: ItemWorldAction[] = [];
    const fertilized: BlockReference[] = [];
    const blocks = new Map<string, BlockReference>((options.blocks ?? []).map((block) => [key(block.position), block]));
    const tags = new Map<string, Set<string>>(
        Object.entries(options.tags ?? {}).map(([name, members]) => [name, new Set(members)])
    );
    const transforms = new Map<string, BlockPlacement>(Object.entries(options.transforms ?? {}));
    const potions = new Map<string, readonly EffectApplication[]>(Object.entries(options.potions ?? {}));
    const structures = new Map<string, BlockPosition>(Object.entries(options.structures ?? {}));
    const instruments = new Map<string, string>(Object.entries(options.instruments ?? {}));
    const unsupported = new Set<ItemWorldActionKind>(options.unsupported ?? []);
    const randoms = options.randoms ?? [0.5];
    const ammo = options.ammo === undefined ? undefined : [...options.ammo];

    const environment: EnvironmentState = { ...DEFAULT_ENVIRONMENT, ...options.environment };
    let state: SourceState = { ...DEFAULT_STATE, ...options.state };
    let target = options.target;
    let draws = 0;

    return {
        actions,
        fertilized,
        blockAt: (position) => blocks.get(key(position)),
        hardnessOf: (block) => options.hardness?.[block.identifier] ?? 1.5,
        stateOf: () => state,
        environment: () => environment,
        targetOf: () => target,
        ...(options.boosts === undefined ? {} : { boostMount: () => options.boosts === true }),
        includes: (set: HolderSet, member: string) =>
            set.kind === 'tag' ? (tags.get(set.tag)?.has(member) ?? false) : set.entries.includes(member),
        transform: (transformer, block, _face) => transforms.get(`${transformer}|${block.identifier}`),
        fertilize: (block) => {
            fertilized.push(block);
            return options.fertilize?.(block) ?? true;
        },
        effectsOf: (potion) => potions.get(potion) ?? [],
        random: () => randoms[Math.min(draws++, randoms.length - 1)]!,
        locate: (destination) => structures.get(destination),
        instrumentSound: (instrument) => instruments.get(instrument),
        ...(options.placeEndCrystal === undefined ? {} : { placeEndCrystal: options.placeEndCrystal }),
        ...(ammo === undefined
            ? {}
            : {
                  takeAmmo: (_source, accepted, keeps, heldOnly = []) => {
                      const stacks = ammo.map((each) => (typeof each === 'string' ? { id: each } : each));
                      const index = stacks.findIndex(({ id }) => accepted.includes(id) || heldOnly.includes(id));
                      const found = stacks[index];
                      if (found === undefined) return state.creative ? { id: 'minecraft:arrow' } : undefined;
                      if (!keeps(found.id)) ammo.splice(index, 1);
                      return found;
                  }
              }),
        ...(options.tieLeashes === undefined ? {} : { tieLeashes: options.tieLeashes }),
        ...(options.hangPainting === undefined ? {} : { hangPainting: options.hangPainting }),
        ...(options.viewHit === undefined ? {} : { viewHit: () => options.viewHit ?? undefined }),
        ...(options.eyesInEntity === undefined ? {} : { eyesInEntity: () => options.eyesInEntity === true }),
        ...(options.entityFits === undefined ? {} : { entityFits: options.entityFits }),
        ...(options.equipOnTarget === undefined ? {} : { equipOnTarget: () => options.equipOnTarget === true }),
        supports: (action) => !unsupported.has(action),
        perform: (action) => {
            actions.push(action);
        },
        performed: <K extends ItemWorldActionKind>(kind: K) =>
            // The `kind` field is the union's discriminant, so a filter on it
            // narrows the variant; TypeScript cannot carry that through a
            // generic predicate.
            actions.filter((action): action is ItemWorldActionOf<K> => action.kind === kind),
        did: (kind) => actions.some((action) => action.kind === kind),
        setState: (next) => {
            state = { ...state, ...next };
        },
        setBlock: (block) => {
            blocks.set(key(block.position), block);
        },
        setTarget: (next) => {
            target = next;
        },
        clear: () => {
            actions.length = 0;
        }
    };
};

/** A plain {@link ItemSource}, so a test does not build one by hand. */
export const testSource = (identifier = 'minecraft:player', runtimeId = 1): ItemSource => ({ identifier, runtimeId });

/** A plain {@link BlockReference} at the Overworld's origin unless a position is given. */
export const testBlock = (
    identifier: string,
    position: BlockPosition = { x: 0, y: 64, z: 0 },
    states: Readonly<Record<string, string | number | boolean>> = {}
): BlockReference => ({ identifier, states, position, dimension: 'minecraft:overworld' });
