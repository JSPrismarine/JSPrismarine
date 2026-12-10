/**
 * The block hook map and the event objects its handlers receive.
 *
 * The names copy Mojang's `BlockCustomComponent` so a future script host can
 * forward a hook straight to a pack's JavaScript without a translation table.
 * The event objects are structural and name only what a handler reads, so the
 * server's own `Player`, `Entity` and `World` classes are assignable to them
 * without this package depending on the server. {@link HookItem} is the same
 * idea for the held item: `@jsprismarine/items`'s `ItemStack` satisfies it
 * and neither package imports the other.
 */

/** A block position in world coordinates, with integer components. */
export interface BlockPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The six faces a placement, interaction or neighbor update can come from. */
export const BLOCK_FACES = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

/** One of {@link BLOCK_FACES}. */
export type BlockFace = (typeof BLOCK_FACES)[number];

/**
 * A point on a block face, each component in [0, 1] and measured from the
 * face's lower north-west corner, which is where Mojang's `faceLocation`
 * starts counting.
 *
 * It is a separate type from {@link BlockPosition} because its components are
 * fractions of a block rather than world coordinates. A slab reads `y` to
 * decide which half it takes.
 */
export interface FaceLocation {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** A block state value as the palette holds it; booleans travel as 0 and 1 on the wire. */
export type BlockStateValue = string | number | boolean;

/**
 * The block a hook fires for: where it is, what it is, and the state values a
 * permutation condition reads.
 */
export interface HookBlock {
    /** The namespaced block identifier, such as `minecraft:oak_stairs`. */
    readonly identifier: string;
    readonly position: BlockPosition;
    /** The dimension the block is in, such as `minecraft:overworld`. */
    readonly dimension: string;
    /**
     * The name of the level the block is in, for a host that runs more than one. Left out, the
     * block is in the default level.
     */
    readonly level?: string;
    /** Every state value the block carries, keyed by state name. */
    readonly states: Readonly<Record<string, BlockStateValue>>;
}

/** An entity or player as a block hook sees one. */
export interface HookActor {
    /** The namespaced entity identifier, such as `minecraft:player`. */
    readonly identifier: string;
    /** The entity's runtime id, as a decimal string, when the host knows it. */
    readonly entityId?: string;
    readonly position: BlockPosition;
    /** The actor's pitch when the host knows it. */
    readonly pitch?: number;
    /** The actor's yaw when the host knows it. */
    readonly yaw?: number;
    /**
     * Whether the actor steps carefully, which is a sneaking player; absent reads as false.
     *
     * @javaSee Entity.isSteppingCarefully
     */
    readonly sneaking?: boolean;
}

/** The player and hit details that distinguish an item placement from a world write. */
export interface BlockPlacementContext {
    /** Who placed the block. */
    readonly placedBy: HookActor;
    /** The item the block came from, when the host resolved it. */
    readonly itemStack?: HookItem;
    /** The face the player clicked. */
    readonly face?: BlockFace;
    /** Where on the clicked face the player clicked. */
    readonly faceLocation?: FaceLocation;
    /** Whether the player was sneaking, Java's `isSecondaryUseActive`. */
    readonly sneaking?: boolean;
    /**
     * Whether the block replaced the one the player clicked, such as short grass, rather than
     * going against its face.
     *
     * @javaSee BlockPlaceContext.replacingClickedOnBlock
     */
    readonly replacingClicked?: boolean;
}

/**
 * The item in the hand that placed, broke or used the block.
 *
 * Mojang's events carry the whole `ItemStack`; this names the two things a
 * block behavior reads off one, so honeycomb, an axe, shears, a bucket and a
 * silk touch enchantment are all decidable without this package depending on
 * `@jsprismarine/items`. That package's `ItemStack` satisfies this
 * structurally, with the same `identifier` getter and the same
 * `get(name): unknown` component reader, so it is assignable here with no
 * adapter and no import in either direction.
 */
export interface HookItem {
    /** The namespaced item identifier, such as `minecraft:honeycomb`. */
    readonly identifier: string;
    /**
     * One of the item's components, by name.
     *
     * @param name - A component name, such as `minecraft:enchantments`.
     * @returns The component's parameters, or undefined when the item does
     *   not carry it.
     */
    get(name: string): unknown;
}

/** What every block hook receives: the block the hook fired for. */
export interface BlockEvent {
    readonly block: HookBlock;
}

/** A block was placed. */
export interface BlockPlaceEvent extends BlockEvent {
    /** What the position held before, which a replaceable block overwrote. */
    readonly previous: HookBlock | undefined;
    /** Who placed it, absent for a placement the world itself performed. */
    readonly placedBy: HookActor | undefined;
    /**
     * The item the placement came out of, absent for a placement the world
     * itself performed.
     */
    readonly itemStack: HookItem | undefined;
    /**
     * The face of the block the new one was placed against, so a pillar takes
     * its axis from the click rather than from where the placer stood.
     * Absent for a placement with no face.
     */
    readonly face: BlockFace | undefined;
    /**
     * Where on that face the click landed, which picks a slab's half and a
     * stair's `upside_down_bit`. Absent when the placement has no face.
     */
    readonly faceLocation: FaceLocation | undefined;
    /**
     * Whether the placer was sneaking, Java's `isSecondaryUseActive`, which keeps a pointed
     * dripstone tip from merging with the one it meets. Absent for a world placement.
     */
    readonly sneaking?: boolean;
    /**
     * Whether the block replaced the one clicked, such as short grass, rather than going against
     * its face. A trapdoor then ignores the clicked face and a lantern looks for support in the
     * order the placer looks. Absent for a world placement and from a host that does not report
     * it, which reads as a click against the face.
     *
     * @javaSee BlockPlaceContext.replacingClickedOnBlock
     */
    readonly replacingClicked?: boolean;
}

/** A block was broken. */
export interface BlockBreakEvent extends BlockEvent {
    /** The block as it was before breaking, which the drop rules read. */
    readonly brokenBlock: HookBlock;
    /** Who broke it, absent for a break the world itself performed. */
    readonly brokenBy: HookActor | undefined;
    /**
     * What the breaker held, which decides silk touch, fortune and whether
     * shears took the leaves. Absent for a bare hand and for a break the
     * world itself performed.
     */
    readonly itemStack: HookItem | undefined;
    /** Whether the held item satisfies this block's `requires_correct_tool` rule, when known. */
    readonly correctTool?: boolean;
    /**
     * Whether the break gives the block's experience, Java's `spawnAfterBreak` flag: a player in
     * survival or adventure with the right tool. False for a creative break, and absent where the
     * host does not say.
     */
    readonly dropsExperience?: boolean;
    /**
     * Whether the breaker takes nothing the block would drop: a creative player. A two-block block
     * takes its other half away quietly then.
     *
     * @javaSee Player.preventsBlockDrops
     */
    readonly preventsDrops?: boolean;
}

/**
 * A player is about to place the block, which a handler can refuse. It runs in the placement's
 * guard stage ([ADR 0013](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/adr/0013-vetoable-actions-are-staged.md)),
 * before anything is written, so `block` is the block that would stand there.
 */
export interface BlockPlayerPlaceBeforeEvent extends BlockEvent {
    /** Who is placing it. */
    readonly player: HookActor;
    /** The face of the block the new one goes against. */
    readonly face: BlockFace;
}

/** A block next to this one changed. */
export interface BlockNeighborChangedEvent extends BlockEvent {
    /** The face the changed neighbor sits on. */
    readonly face: BlockFace;
    readonly neighbor: HookBlock;
    /**
     * The neighbor before the change, when the host knows it: a write reports what it replaced,
     * but a shape update asked of a block on its own has no change to report.
     */
    readonly previous?: HookBlock | undefined;
}

/** A scheduled or random tick reached the block. */
export interface BlockTickEvent extends BlockEvent {
    /** The world tick counter when the hook fired. */
    readonly tick: number;
}

/** A player used the block. */
export interface BlockPlayerInteractEvent extends BlockEvent {
    readonly player: HookActor;
    /** Whether the player was sneaking when the interaction began. */
    readonly sneaking?: boolean;
    /** The face the player clicked, absent when the interaction has no face. */
    readonly face: BlockFace | undefined;
    /** Where on the face the click landed. */
    readonly faceLocation: FaceLocation | undefined;
    /**
     * What the player held, which decides waxing, scraping, filling and
     * lighting. Absent for a bare hand.
     */
    readonly itemStack: HookItem | undefined;
}

/** An entity walked onto the block, or stands on it. */
export interface BlockStepOnEvent extends BlockEvent {
    readonly entity: HookActor;
    /**
     * True when the entity stands on top of the block, which runs every tick it stays there on
     * the ground, as Java's `Block.stepOn` does. Absent when the entity's box has just moved into
     * the block, as Java's `Block.entityInside` hears it.
     *
     * @javaSee Entity.applyEffectsFromBlocks(Ljava/util/List;Z)V
     */
    readonly standing?: boolean;
}

/** An entity landed on the block after falling at least the component's distance. */
export interface BlockEntityFallOnEvent extends BlockEvent {
    readonly entity: HookActor;
    /** How far the entity fell, in blocks. */
    readonly fallDistance: number;
}

/** An entity executed a named event on this block. */
export interface BlockEntityEvent extends BlockEvent {
    /** The entity that executed the event. */
    readonly entitySource: HookActor;
    /** The event name the entity executed. */
    readonly name: string;
}

/** The redstone power reaching the block changed. */
export interface BlockRedstoneUpdateEvent extends BlockEvent {
    /** The power now reaching the block, 0 to 15. */
    readonly power: number;
}

/**
 * The block was replaced by a different block. `block` is the block that stood there, as it stood,
 * and the replacement is already written.
 */
export interface BlockRemoveEvent extends BlockEvent {
    /** The block written in its place, air when it was taken away. */
    readonly replacedBy: HookBlock;
    /** Whether a piston moved the block away, rather than something removing it. */
    readonly movedByPiston: boolean;
}

/** One of the block's own state values changed in place. */
export interface BlockStateChangeEvent extends BlockEvent {
    /** The state that changed. */
    readonly state: string;
    readonly previousValue: BlockStateValue;
    readonly newValue: BlockStateValue;
}

/**
 * The object form of an `onPlayerInteract` answer, for an interaction that
 * costs the player the held item or swaps it for another.
 *
 * It consumes the click exactly as returning `true` does, and adds what the
 * boolean cannot say. The handler has no inventory to change, so the host that
 * dispatched the click changes the player's. The portal family answers with
 * `consumesHeldItem` when a held eye of ender fills an end portal frame, and
 * the cauldron family with `heldItemBecomes` when a bucket fills or empties.
 */
export interface BlockInteractResult {
    /** The handler consumed the interaction. */
    readonly consumed: true;
    /**
     * Whether the interaction spends one of the held item. The host takes it out of the hand,
     * outside creative.
     */
    readonly consumesHeldItem?: boolean;
    /**
     * The item, as a Bedrock identifier, that one of the held item turns into, such as the empty
     * bucket a water bucket leaves after filling a cauldron. The new item replaces the last one
     * held, or goes into the inventory beside the rest of the stack and onto the ground when that
     * is full. A creative
     * player keeps the held item and gets the new one only when the inventory has none.
     * It implies {@link consumesHeldItem}.
     */
    readonly heldItemBecomes?: string;
    /**
     * An item the interaction hands the player, such as the plant a flower pot gives back: the
     * host puts it in the inventory, or on the ground when that is full, and leaves the held
     * item alone.
     */
    readonly givesItem?: { readonly identifier: string; readonly count: number };
}

/** Bone meal used on a block. */
export type BlockBoneMealEvent = BlockEvent;

/** A blast that triggers blocks rather than breaking them, such as a wind charge's, reached the block. */
export type BlockExplosionHitEvent = BlockEvent;

/**
 * A projectile flew into the block, which Java's `BlockBehaviour.onProjectileHit` hears.
 *
 * @javaSee BlockBehaviour.onProjectileHit
 */
export interface BlockProjectileHitEvent extends BlockEvent {
    /** The projectile's entity type, as Bedrock names it, such as `minecraft:thrown_trident`. */
    readonly projectile: string;
    /** Whether it was burning, Java's `isOnFire`: a flaming arrow lights a candle, a campfire or TNT. */
    readonly onFire: boolean;
    /** How fast it flew, in blocks per tick. */
    readonly speed: number;
    /**
     * Whether it may change the world there, Java's `Projectile.mayInteract`: one a player shot
     * may, and one a mob shot only while `mobGriefing` holds.
     *
     * @javaSee Projectile.mayInteract
     */
    readonly mayInteract: boolean;
    /**
     * Whether it may break the block, Java's `Projectile.mayBreak`: a projectile in the
     * `minecraft:impact_projectiles` entity tag, while `projectilesCanBreakBlocks` holds.
     *
     * @javaSee Projectile.mayBreak
     */
    readonly mayBreak: boolean;
}

/**
 * The hook map `@jsprismarine/content` dispatches for blocks.
 *
 * A component never implements one of these. Components carry parameters and
 * declare which hooks their parameters can reach; behaviors carry the code.
 * That split is the seam the behavior families are written against.
 */
export interface BlockHooks {
    /** Runs after the block is placed and its state is committed. */
    onPlace: (event: BlockPlaceEvent) => void;
    /** Runs after the block is removed, with the broken block still readable. */
    onBreak: (event: BlockBreakEvent) => void;
    /** Runs when a neighboring position changes, once per changed face. */
    onNeighborChanged: (event: BlockNeighborChangedEvent) => void;
    /** Runs on a random tick, for a block the random tick table includes. */
    onRandomTick: (event: BlockTickEvent) => void;
    /** Runs on the interval `minecraft:tick` declares. */
    onTick: (event: BlockTickEvent) => void;
    /**
     * Runs when a player uses the block.
     *
     * @returns True or a {@link BlockInteractResult} when the handler consumed
     *   the interaction, which stops later handlers and the default item use;
     *   undefined to decline.
     */
    onPlayerInteract: (event: BlockPlayerInteractEvent) => boolean | BlockInteractResult | undefined;
    /** Runs when an entity's feet enter the block's position. */
    onStepOn: (event: BlockStepOnEvent) => void;
    /** Runs when an entity lands on the block, for a block with `minecraft:entity_fall_on`. */
    onEntityFallOn: (event: BlockEntityFallOnEvent) => void;
    /** Runs when an entity executes a named event on the block. */
    onEntity: (event: BlockEntityEvent) => void;
    /** Runs when the redstone power reaching the block changes. */
    onRedstoneUpdate: (event: BlockRedstoneUpdateEvent) => void;
    /** Runs when one of the block's own state values changes in place. */
    onBlockStateChange: (event: BlockStateChangeEvent) => void;
    /**
     * Runs when a write that tells its neighbors replaces the block with a different one, after the
     * replacement is written and before its `onPlace`, Java's `affectNeighborsAfterRemoval`. This
     * is how a block reaches past its six neighbors once it is gone, as redstone dust tells the
     * dust at its corners.
     */
    onRemove: (event: BlockRemoveEvent) => void;
    /**
     * Runs before a player places the block.
     *
     * @returns True to refuse the placement, which stops later handlers;
     *   undefined to let it go on.
     */
    beforeOnPlayerPlace: (event: BlockPlayerPlaceBeforeEvent) => boolean | undefined;
    /**
     * Runs when bone meal is used on the block, Java's `BonemealableBlock`: what
     * `performBonemeal` grows, when `isBonemealSuccess` rolls it.
     *
     * @returns True when the block is a bone meal target (`isValidBonemealTarget`), which
     *   spends the bone meal whether or not the roll grew anything; undefined to decline,
     *   which leaves the bone meal in the hand.
     */
    onBoneMeal: (event: BlockBoneMealEvent) => boolean | undefined;
    /**
     * Asked before a player's placement is written: whether the block would stay where it goes,
     * Java's `canSurvive` as `BlockItem.canPlace` asks it. The event is the one `onPlace` would
     * get, with the block not yet in the world.
     *
     * @returns False to refuse the placement, as Java's item refuses a block that could not
     *   survive there; undefined to let it go on.
     */
    survivesPlacement: (event: BlockPlaceEvent) => boolean | undefined;
    /**
     * Runs when a blast that triggers blocks reaches the block, Java's `onExplosionHit` for an
     * explosion whose `canTriggerBlocks` holds: a wind charge's burst presses a button or opens a
     * door. A blast that breaks blocks raises `onBreak` instead.
     */
    onExplosionHit: (event: BlockExplosionHitEvent) => void;
    /** Runs when a projectile flies into the block, Java's `onProjectileHit`. */
    onProjectileHit: (event: BlockProjectileHitEvent) => void;
}

/**
 * Every hook name, in the order the package documents them. The type test
 * beside this declaration fails when {@link BlockHooks} gains a hook the list
 * does not, so the two cannot drift.
 */
export const BLOCK_HOOK_NAMES = [
    'onPlace',
    'onBreak',
    'onNeighborChanged',
    'onRandomTick',
    'onTick',
    'onPlayerInteract',
    'onStepOn',
    'onEntityFallOn',
    'onEntity',
    'onRedstoneUpdate',
    'onBlockStateChange',
    'onRemove',
    'beforeOnPlayerPlace',
    'onBoneMeal',
    'survivesPlacement',
    'onExplosionHit',
    'onProjectileHit'
] as const satisfies readonly (keyof BlockHooks)[];

/** One of {@link BLOCK_HOOK_NAMES}. */
export type BlockHookName = (typeof BLOCK_HOOK_NAMES)[number];
