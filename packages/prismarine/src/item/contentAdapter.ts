/**
 * The optional `items` group of `ServerWorldAdapter`, which only
 * `@jsprismarine/item-behaviors` asks for.
 *
 * Seven members and one {@link ContentItemAccess.perform} over a
 * tagged union. The union is the reason this group is worth a module of its
 * own: the variants split cleanly in two, and the split is what decides which
 * subsystem owes which half.
 *
 * A variant whose subject is a **place in the world** - putting a block down,
 * taking one out, lighting one, bone-mealing one, spawning something, playing
 * a sound - is performed here, over the block, entity and effect groups the
 * adapter already carries. A variant whose subject is an **entity, an
 * inventory or a screen** needs an entity index and a player session, which
 * this subsystem does not have, so it goes to {@link ItemActorPort}. The two
 * halves are derived from the union with `Exclude`, so a new variant lands in
 * one of them and the exhaustive switch below stops compiling until it is
 * handled.
 */
import { relative } from '@jsprismarine/engine-systems';
import type {
    AmmoStack,
    BlockFace,
    BlockPlacement,
    BlockPosition,
    BlockReference,
    EffectApplication,
    EnvironmentState,
    EquipmentSlot,
    FluidClip,
    ItemSource,
    ItemWorldAction,
    ItemWorldActionKind,
    ItemWorldActionOf,
    SourceState,
    ViewHit
} from '@jsprismarine/item-behaviors';
import type { ItemStack } from '@jsprismarine/items';

import { holderSetIncludes } from './holderSets';
import { instrumentSoundOf } from './instruments';
import { bedrockEntityIdentifierOf } from '../entity/identifierMapping';

import type {
    ContentBlock,
    ContentEffectSink,
    ContentEntityAccess,
    ContentItemAccess,
    ContentLevelFacts
} from '../content/world/adapter';
import type { ContentLookup } from '../content/world/views';
import type { ContentBlockGroup } from '../block/contentAdapter';

/** What an empty position holds, which is what breaking a block leaves behind. */
const AIR: ContentBlock = { identifier: 'minecraft:air', states: {} };

/** What `minecraft:flint_and_steel` and a fire charge put down. */
const FIRE = 'minecraft:fire';

/** The `kind`s whose subject is a place in the world rather than an entity. */
export const WORLD_ITEM_ACTION_KINDS = [
    'place-block',
    'break-block',
    'ignite',
    'play-sound',
    'play-block-sound',
    'spawn-entity'
] as const satisfies readonly ItemWorldAction['kind'][];

/** The same kinds as a set, which is what `supports` asks. */
const WORLD_ITEM_ACTION_KIND_SET: ReadonlySet<ItemWorldActionKind> = new Set(WORLD_ITEM_ACTION_KINDS);

/** An action this subsystem performs itself, over the block, entity and effect groups. */
export type WorldItemAction = ItemWorldActionOf<(typeof WORLD_ITEM_ACTION_KINDS)[number]>;

/**
 * An action whose subject is an entity, an inventory or a screen.
 *
 * Derived rather than listed, so a new variant of `ItemWorldAction` joins
 * this half by default and the exhaustive switch in
 * {@link createContentItemGroup} is what forces a decision about it.
 */
export type ActorItemAction = Exclude<ItemWorldAction, WorldItemAction>;

/**
 * What only the subsystems holding the entity index and the player sessions
 * can answer or do.
 *
 * Three required members rather than one per action: the half of the union
 * this port owns stays a union, so adding an effect is a new case in its
 * switch. Optional capability queries let a behavior check whether an entity
 * accepts a name tag or dye, or whether the port performs an action kind at
 * all, before it consumes the item.
 */
export interface ItemActorPort {
    /** Everything a behavior reads about the entity using the item. */
    stateOf(source: ItemSource): SourceState;
    /** Finds and takes the ammo a shot fires; see `ItemWorld.takeAmmo`. */
    takeAmmo?(
        source: ItemSource,
        accepted: readonly string[],
        keeps: (identifier: string) => boolean,
        /** Ammo taken only from a hand, as a crossbow takes a firework rocket. */
        heldOnly?: readonly string[]
    ): AmmoStack | undefined;
    /** The entity an interaction landed on, or undefined when it landed on a block or nothing. */
    targetOf(source: ItemSource): ItemSource | undefined;
    /** Boosts the mount the user steers with the item, and says whether it did, when the host has mounts. */
    boostMount?(source: ItemSource, item: string): boolean;
    /** Whether a target entity accepts a name tag, when the host can answer. */
    canNameEntity?(target: ItemSource): boolean;
    /** Whether a target entity accepts this dye, when the host can answer. */
    canDyeEntity?(target: ItemSource, color: string): boolean;
    /** The nearest structure in a structure tag, when the host has a structure search. */
    locate?(destination: string, origin: BlockPosition): BlockPosition | undefined;
    /** Where the source's view first meets a block, stopping at the fluids named; see `WorldActions.viewHit`. */
    viewHit?(source: ItemSource, fluid: FluidClip): ViewHit | undefined;
    /** Whether the source's eyes are inside an entity it could pick; see `WorldActions.eyesInEntity`. */
    eyesInEntity?(source: ItemSource): boolean;
    /** Whether a new entity of a type would stand clear at a position; see `WorldActions.entityFits`. */
    entityFits?(identifier: string, position: BlockPosition): boolean;
    /** Puts an item on the entity a use landed on, and says whether it took it; see `WorldActions.equipOnTarget`. */
    equipOnTarget?(target: ItemSource, slot: EquipmentSlot, item: ItemStack): boolean;
    /** Whether the port performs an action of this kind, when it can say. */
    supports?(action: ItemWorldActionKind): boolean;
    /** Does one thing to an entity, an inventory or a screen. */
    perform(action: ActorItemAction): void;
}

/**
 * What a `minecraft:block_transformer` turns a block into.
 *
 * Injected rather than computed here, because the table is Java's own
 * `block_transformer` registry and `src/item/blockTransformers.ts` resolves
 * it over the built content; the server wires that resolver in. The default
 * answers nothing for every block, which is the interface's own "this
 * transformer has no rule here", so an axe declines to strip rather than
 * stripping a log into something guessed.
 */
export type BlockTransformers = (
    transformer: string,
    block: ContentBlock & { readonly position: BlockPosition },
    face: BlockFace
) => BlockPlacement | undefined;

/**
 * The effects one potion identifier applies.
 *
 * Injected for the same reason: Java keeps its 47 potions in code, in
 * `Potions`, so no pack publishes them and the server has to answer. The
 * default is the empty list, which is also what a water bottle gives.
 */
export type PotionEffects = (potion: string) => readonly EffectApplication[];

/** What {@link createContentItemGroup} is built over. */
export interface ContentItemGroupOptions {
    /** The block group this subsystem also owns, which the four block variants go through. */
    readonly blocks: ContentBlockGroup;
    readonly entities: ContentEntityAccess;
    readonly effects: ContentEffectSink;
    readonly level: ContentLevelFacts;
    /** The name of the level this group covers, which the block hooks carry; left out for the default level. */
    readonly levelName?: string;
    /** The entity-facing half of the union, plus the two queries about the user. */
    readonly actors: ItemActorPort;
    /** The built content, read at call time; see {@link ContentLookup}. */
    readonly content: ContentLookup;
    /** Places an end crystal after the host validates its support and spawn volume. */
    readonly placeEndCrystal?: (base: BlockPosition) => boolean;
    /** Ties a player's leashed mobs to a fence, through the entity runtime. */
    readonly tieLeashes?: (source: ItemSource, fence: BlockPosition) => boolean;
    readonly transformers?: BlockTransformers;
    readonly potions?: PotionEffects;
}

/** A block placement as the adapter's block group takes one; the two records agree field for field. */
const asBlock = (placement: BlockPlacement): ContentBlock => ({
    identifier: placement.identifier,
    states: placement.states
});

/**
 * Builds the `items` group over the block, entity and effect groups of one
 * dimension.
 *
 * @throws {never} Nothing here throws on its own; a member the actor port has
 *   not supplied throws from the port.
 */
export const createContentItemGroup = (options: ContentItemGroupOptions): ContentItemAccess => {
    const { blocks, entities, effects, level, actors, content } = options;
    const transformers = options.transformers ?? (() => undefined);
    const potions = options.potions ?? (() => []);

    /**
     * Bone meal, Java's `BoneMealItem.useOn`: the block's `onBoneMeal` decides whether it takes
     * it and what grows, which is each family's `BonemealableBlock` rule.
     *
     * A family with no `onBoneMeal` yet still gets one growth step from its random tick, which is
     * as near as it comes, and only a block that random-ticks takes the bone meal at all; a stone
     * block leaves it in the hand.
     *
     * @javaSee BoneMealItem.useOn
     */
    const fertilize = (target: BlockReference): boolean => {
        const block = blocks.get(target.position);
        if (!block) return false;

        const hooks = content().blocks.types.get(block.identifier)?.state(block.states).content.hooks;
        if (!hooks) return false;

        const event = {
            block: {
                identifier: block.identifier,
                position: target.position,
                dimension: level.dimension,
                level: options.levelName,
                states: block.states
            }
        };
        if (hooks.has('onBoneMeal')) return hooks.dispatchFirst('onBoneMeal', event) === true;
        if (!hooks.has('onRandomTick')) return false;
        hooks.dispatch('onRandomTick', { ...event, tick: level.gameTime() });
        return true;
    };

    const perform = (action: ItemWorldAction): void => {
        switch (action.kind) {
            case 'place-block':
                blocks.set(action.position, asBlock(action.placement), true);
                return;
            case 'break-block':
                // No loot: this is a bucket taking a fluid or a shovel taking
                // the top off, not a block being mined.
                blocks.set(action.position, AIR, true);
                return;
            case 'ignite': {
                // The fire goes on the face that was clicked, and only where
                // nothing stands. Whether it then survives is the fire
                // family's rule rather than the item's.
                const at = relative(action.position, action.face);
                if (blocks.get(at)?.identifier !== 'minecraft:air') return;
                blocks.set(at, { identifier: FIRE, states: {} }, true);
                return;
            }
            case 'play-sound':
                effects.playSound(action.position, action.sound, {
                    ...(action.follows === undefined ? {} : { follows: String(action.follows.runtimeId) }),
                    ...(action.madeBy === undefined ? {} : { source: String(action.madeBy.runtimeId) })
                });
                return;
            case 'play-block-sound':
                effects.playBlockSound?.(action.position, action.sound);
                return;
            case 'spawn-entity': {
                const built = content();
                const identifier = bedrockEntityIdentifierOf(action.identifier, (candidate) =>
                    built.entities.registry.has(candidate)
                );
                if (identifier !== undefined)
                    entities.spawn(identifier, action.position, action.data, {
                        ...(action.yaw === undefined ? {} : { yaw: action.yaw }),
                        ...(action.name === undefined ? {} : { name: action.name })
                    });
                return;
            }
            default:
                return actors.perform(action);
        }
    };

    return {
        stateOf: (source) => actors.stateOf(source),
        ...(actors.takeAmmo === undefined
            ? {}
            : {
                  takeAmmo: (
                      source: ItemSource,
                      accepted: readonly string[],
                      keeps: (identifier: string) => boolean,
                      heldOnly?: readonly string[]
                  ) => actors.takeAmmo?.(source, accepted, keeps, heldOnly)
              }),
        targetOf: (source) => actors.targetOf(source),
        boostMount: (source, item) => actors.boostMount?.(source, item) ?? false,
        canDyeEntity: (target, color) => actors.canDyeEntity?.(target, color) ?? true,
        canNameEntity: (target) => actors.canNameEntity?.(target) ?? true,
        locate: (destination, origin) => actors.locate?.(destination, origin),
        viewHit: (source, fluid) => actors.viewHit?.(source, fluid),
        eyesInEntity: (source) => actors.eyesInEntity?.(source) ?? false,
        entityFits: (identifier, position) => actors.entityFits?.(identifier, position) ?? true,
        equipOnTarget: (target, slot, item) => actors.equipOnTarget?.(target, slot, item) ?? false,
        instrumentSound: (instrument) => instrumentSoundOf(content().definitions, instrument),
        // The six world kinds are performed here, so the only kinds in question are the
        // port's; a port that cannot say is taken to perform them all.
        supports: (action) => WORLD_ITEM_ACTION_KIND_SET.has(action) || (actors.supports?.(action) ?? true),
        environment: (): EnvironmentState => ({
            dimension: level.dimension,
            timeOfDay: level.dayTime(),
            spawnPosition: level.spawnPosition(),
            waterEvaporates: level.waterEvaporates === true
        }),
        includes: (set, member) => holderSetIncludes(content().tags, set, member),
        transform: (transformer, block, face) => transformers(transformer, block, face),
        fertilize,
        effectsOf: (potion) => potions(potion),
        placeEndCrystal: (base) => options.placeEndCrystal?.(base) ?? false,
        tieLeashes: (source, fence) => options.tieLeashes?.(source, fence) ?? false,
        hangPainting: (position, face) => entities.spawn('minecraft:painting', position, { facing: face }) !== 0,
        perform
    };
};
