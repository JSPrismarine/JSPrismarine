/**
 * The seam between an item behavior and the world it acts on.
 *
 * Everything in this package reaches the world through {@link WorldActions}
 * and nothing else, so the behavior families compile and test without the
 * server. The interface has nine required queries and one
 * {@link WorldActions.perform}; optional queries let a host decline an
 * entity action before the item is consumed, trace a view, answer a structure
 * search, or say which actions it performs at all. World changes remain variants of
 * {@link ItemWorldAction} rather than new methods every adapter has to grow.
 */
import type { BlockFace, BlockPosition, BlockReference, HolderSet, ItemSource, ItemStack } from '@jsprismarine/items';

export type { BlockFace, BlockPosition, BlockReference, HolderSet, ItemSource } from '@jsprismarine/items';

/** A block identifier with the state values it is placed with. */
export interface BlockPlacement {
    /** The Bedrock block identifier. */
    readonly identifier: string;
    /** The state values, keyed by Bedrock state name, empty for the default state. */
    readonly states: Readonly<Record<string, string | number | boolean>>;
}

/** One status effect as a behavior asks for it, in Java's own units. */
export interface EffectApplication {
    /** The effect identifier, such as `minecraft:regeneration`. */
    readonly id: string;
    /** How long it lasts, in ticks. */
    readonly durationTicks: number;
    /** The level above the first, so Regeneration II is amplifier 1. */
    readonly amplifier: number;
    /** Whether the client draws the icon. */
    readonly showIcon: boolean;
}

/** One status effect the source already has, which `can_always_eat` and the formulas read. */
export interface ActiveEffect {
    /** The effect identifier. */
    readonly id: string;
    /** The level above the first. */
    readonly amplifier: number;
}

/**
 * What a behavior needs to know about the entity using the item.
 *
 * One query rather than eight accessors, because every field is cheap for a
 * server that already has the entity and a behavior usually reads two of them.
 */
export interface SourceState {
    /** Where the source is. */
    readonly position: BlockPosition;
    /** Whether the source may use items without consuming them. */
    readonly creative: boolean;
    /** Whether the source is standing on something, which divides mining speed by five. */
    readonly onGround: boolean;
    /** Whether the source's eyes are in water, which scales mining speed. */
    readonly eyeInWater: boolean;
    /** Whether the source is gliding, which is what a firework rocket boosts. */
    readonly gliding: boolean;
    /** Whether the source is in water or rain, which is what Riptide needs. */
    readonly inWaterOrRain: boolean;
    /** How far the source has fallen, in blocks, which the mace scales its hit by. */
    readonly fallDistance: number;
    /** The status effects currently on the source. */
    readonly effects: readonly ActiveEffect[];
    /** The cooldown groups the source is currently waiting out. */
    readonly cooldownGroups: readonly string[];
    /** How full the source's hunger bar is, 0 to 20, which decides whether food is edible. */
    readonly foodLevel: number;
    /**
     * Which way the source faces, in degrees, Java's `getYRot`, which a placed boat takes. Left
     * out where the host cannot say, and the boat then faces south.
     */
    readonly yaw?: number;
}

/** What a behavior needs to know about the world around the source. */
export interface EnvironmentState {
    /** The dimension identifier, such as `minecraft:overworld`. */
    readonly dimension: string;
    /** The time of day in ticks, 0 to 23999, which a clock reads. */
    readonly timeOfDay: number;
    /** The world spawn point, which a compass points at. */
    readonly spawnPosition: BlockPosition;
    /**
     * Whether water poured here evaporates, as it does in the Nether. Left out reads as false.
     *
     * @javaSee EnvironmentAttributes.WATER_EVAPORATES
     */
    readonly waterEvaporates?: boolean;
}

/** Which map operation a {@link MapAction} asks for. */
export type MapOperation = 'create' | 'clone' | 'extend' | 'lock';

/** Where an equipped item goes, named the way `minecraft:equippable` names it. */
export type EquipmentSlot =
    'any' | 'hand' | 'mainhand' | 'offhand' | 'armor' | 'head' | 'chest' | 'legs' | 'feet' | 'body' | 'saddle';

/** Put a block in the world, which is what a bucket, a fire starter and a tilled hoe all do. */
export interface PlaceBlockAction {
    readonly kind: 'place-block';
    readonly position: BlockPosition;
    readonly placement: BlockPlacement;
}

/** Take a block out of the world, which is how a bucket picks a fluid up. */
export interface BreakBlockAction {
    readonly kind: 'break-block';
    readonly position: BlockPosition;
}

/**
 * One piece of ammo a shot takes: its item, and the components its stack carries, such as the
 * explosions of a firework rocket a crossbow loads. Java keeps the whole stack it took.
 */
export interface AmmoStack {
    readonly id: string;
    /** The stack's own Java components, by id; none for a plain arrow. */
    readonly components?: Readonly<Record<string, unknown>>;
}

/** Spawn an entity, from a spawn egg, a mob bucket or a boat. */
export interface SpawnEntityAction {
    readonly kind: 'spawn-entity';
    readonly identifier: string;
    readonly position: BlockPosition;
    /** The entity's own stored data, such as a bucketed fish's variant. */
    readonly data?: Readonly<Record<string, unknown>>;
    /** Which way the entity faces, in degrees, as a placed boat takes its placer's yaw. */
    readonly yaw?: number;
    /** The name the entity carries, from the stack's `minecraft:custom_name`. */
    readonly name?: string;
}

/**
 * Set a firework rocket off, from a block or to boost a glide. Its own action rather than a
 * spawn, because the rocket is answerable to the one who set it off, and a boost rides with them.
 */
export interface LaunchFireworkAction {
    readonly kind: 'launch-firework';
    /** Who set it off, whom its blast is answerable to. */
    readonly source: ItemSource;
    /** Where it starts: just off the face it was used on, or the glider's feet for a boost. */
    readonly position: { readonly x: number; readonly y: number; readonly z: number };
    /** The rocket stack's `minecraft:fireworks`: its flight and its explosions. */
    readonly fireworks: unknown;
    /** Whether it rides along with `source`, boosting the glide. */
    readonly attached: boolean;
}

/** Throw or shoot something, which covers arrows, snowballs, potions and tridents. */
export interface LaunchProjectileAction {
    readonly kind: 'launch-projectile';
    readonly identifier: string;
    readonly source: ItemSource;
    /** Launch speed in blocks per tick, as Java's `shootFromRotation` takes it. */
    readonly power: number;
    /** Spread in degrees; zero is dead on the view ray. */
    readonly inaccuracy: number;
    /**
     * Degrees added to the shooter's pitch for the vertical part of the aim only, which tilts an
     * experience bottle or a thrown potion 20 degrees above the view. Absent is none.
     *
     * @javaSee Projectile.shootFromRotation
     */
    readonly pitchOffset?: number;
    /** The projectile's own data, such as a tipped arrow's potion contents. */
    readonly data?: Readonly<Record<string, unknown>>;
}

/** Play a sound at a position. */
export interface PlaySoundAction {
    readonly kind: 'play-sound';
    readonly sound: string;
    readonly position: BlockPosition;
    /**
     * The entity the sound comes from and follows as it moves, as Java plays a sound from an
     * entity, or undefined for a sound that stays where it started.
     * @javaSee Level.playSound(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
     */
    readonly follows?: ItemSource;
    /** The player whose own client plays the sound itself, which is left out of the audience. */
    readonly madeBy?: ItemSource;
}

/**
 * A sound a block's material makes, which the edition picks from the block itself.
 *
 * `item-use-on` is the noise a tool makes on a block it changes: a hoe tilling dirt, an axe
 * stripping a log, a shovel flattening grass into a path. Bedrock sends it as the
 * `ITEM_USE_ON` level sound event with the block's runtime id, so the client plays whatever
 * that block is made of, and has no sound by Java's name for any of them.
 */
export type BlockSound = 'item-use-on';

/** Play the sound of the block that now stands at a position. */
export interface PlayBlockSoundAction {
    readonly kind: 'play-block-sound';
    readonly sound: BlockSound;
    readonly position: BlockPosition;
}

/** Give an entity status effects, which is the consumable effect path. */
export interface ApplyEffectsAction {
    readonly kind: 'apply-effects';
    readonly target: ItemSource;
    readonly effects: readonly EffectApplication[];
}

/** Take status effects off an entity. */
export interface RemoveEffectsAction {
    readonly kind: 'remove-effects';
    readonly target: ItemSource;
    /** Which effects to remove, or absent for every one of them, which is milk. */
    readonly effects?: HolderSet;
}

/** Hurt an entity, which an ender pearl does to its thrower. */
export interface DamageEntityAction {
    readonly kind: 'damage-entity';
    readonly target: ItemSource;
    readonly amount: number;
    readonly damageType: string;
}

/** Restore hunger and saturation, which is what eating is for. */
export interface FeedAction {
    readonly kind: 'feed';
    readonly target: ItemSource;
    /** Half-drumsticks restored, from `minecraft:food`. */
    readonly nutrition: number;
    /** Saturation restored, already the absolute figure Java stores. */
    readonly saturation: number;
}

/** Move an entity to a random nearby position, which is the chorus fruit. */
export interface TeleportRandomlyAction {
    readonly kind: 'teleport-randomly';
    readonly target: ItemSource;
    readonly radius: number;
}

/** Give experience, which is the experience bottle. */
export interface GrantExperienceAction {
    readonly kind: 'grant-experience';
    readonly target: ItemSource;
    readonly amount: number;
}

/** Start an item cooldown, keyed by the group `minecraft:use_cooldown` names. */
export interface StartCooldownAction {
    readonly kind: 'start-cooldown';
    readonly source: ItemSource;
    readonly group: string;
    readonly ticks: number;
}

/**
 * Spend durability.
 *
 * The amount has already been through `spendDurability`, so it accounts for
 * Unbreaking and for an item with no `minecraft:max_damage`. A zero amount is
 * never performed.
 */
export interface ConsumeDurabilityAction {
    readonly kind: 'consume-durability';
    readonly source: ItemSource;
    readonly amount: number;
    /** Whether that damage finished the item off. */
    readonly broke: boolean;
}

/** Put an item in the source's inventory, or drop it when there is no room. */
export interface GiveItemAction {
    readonly kind: 'give-item';
    readonly source: ItemSource;
    readonly item: ItemStack;
}

/** Put an item on an entity, which is armor, a saddle, a harness or horse armor. */
export interface EquipAction {
    readonly kind: 'equip';
    readonly target: ItemSource;
    readonly slot: EquipmentSlot;
    readonly item: ItemStack;
    /**
     * Whether the target is wearing the item out of its own hand, which makes the equip a swap:
     * one item leaves the hand for the slot, and what the slot held goes to the hand, or to the
     * inventory while the hand still holds more. Java's `Equippable.swapWithEquipmentSlot`.
     */
    readonly fromHand?: boolean;
}

/** Name an entity, which is the name tag. */
export interface NameEntityAction {
    readonly kind: 'name-entity';
    readonly target: ItemSource;
    readonly name: string;
}

/** Tie a lead between two entities, or to a fence when the target is a knot. */
export interface AttachLeadAction {
    readonly kind: 'attach-lead';
    readonly source: ItemSource;
    readonly target: ItemSource;
}

/** Color an entity, which is a dye on a sheep, a collar or a harness. */
export interface DyeEntityAction {
    readonly kind: 'dye-entity';
    readonly target: ItemSource;
    readonly color: string;
}

/** Shear an entity, which is what shears do to a sheep or a snow golem. */
export interface ShearEntityAction {
    readonly kind: 'shear-entity';
    readonly target: ItemSource;
}

/** Set something on fire, which is flint and steel, a fire charge and Flame. */
export interface IgniteAction {
    readonly kind: 'ignite';
    readonly position: BlockPosition;
    readonly face: BlockFace;
}

/** Brush a block, which the brush does one step at a time. */
export interface BrushAction {
    readonly kind: 'brush';
    readonly source: ItemSource;
    readonly position: BlockPosition;
}

/** Raise or lower a shield. */
export interface BlockingAction {
    readonly kind: 'blocking';
    readonly source: ItemSource;
    /** Whether blocking starts or stops. */
    readonly active: boolean;
    /** How long before the block takes effect, in ticks. */
    readonly delayTicks: number;
}

/** Disable an entity's shield, which an axe hit does for five seconds. */
export interface DisableShieldAction {
    readonly kind: 'disable-shield';
    readonly target: ItemSource;
    readonly ticks: number;
}

/** Create, clone, extend or lock a map. */
export interface MapAction {
    readonly kind: 'map';
    readonly operation: MapOperation;
    readonly source: ItemSource;
    readonly item: ItemStack;
}

/**
 * Throw a signal that flies toward a position, which is the eye of ender.
 *
 * The behavior has already asked {@link WorldActions.locate} where to send
 * it: a signal with nowhere to go is never thrown, because Java throws
 * nothing when no stronghold is in range.
 */
export interface SignalAction {
    readonly kind: 'signal';
    readonly source: ItemSource;
    /** What the signal drops when it survives its flight, which is the stack it was thrown as. */
    readonly item: ItemStack;
    /** Where it flies toward, which is the located structure's generation point. */
    readonly target: BlockPosition;
}

/** Open a screen for the source, which is the book editor and the lectern. */
export interface OpenScreenAction {
    readonly kind: 'open-screen';
    readonly source: ItemSource;
    readonly screen: string;
    readonly item: ItemStack;
}

/** Cast or reel in a fishing line. */
export interface FishingAction {
    readonly kind: 'fishing';
    readonly source: ItemSource;
    /** Whether the line goes out or comes back. */
    readonly cast: boolean;
}

/**
 * Which fluids stop a view ray, Java's `ClipContext.Fluid`: none, only a source, or any fluid.
 *
 * @javaSee ClipContext$Fluid.ANY
 */
export type FluidClip = 'none' | 'source_only' | 'any';

/** Where a source's view ray first met a block or a fluid, Java's `BlockHitResult`. */
export interface ViewHit {
    /** The block the ray met, which is the fluid's own block when it met a fluid's surface. */
    readonly block: BlockReference;
    /** The face of the block the ray came in through. */
    readonly face: BlockFace;
    /** The exact point the ray met the block's outline or the fluid's surface. */
    readonly location: BlockPosition;
}

/** Everything a vanilla item behavior does to the world, as one tagged union. */
export type ItemWorldAction =
    | ApplyEffectsAction
    | AttachLeadAction
    | BlockingAction
    | BreakBlockAction
    | BrushAction
    | ConsumeDurabilityAction
    | DamageEntityAction
    | DisableShieldAction
    | DyeEntityAction
    | EquipAction
    | FeedAction
    | FishingAction
    | GiveItemAction
    | GrantExperienceAction
    | IgniteAction
    | LaunchFireworkAction
    | LaunchProjectileAction
    | MapAction
    | NameEntityAction
    | OpenScreenAction
    | PlaceBlockAction
    | PlayBlockSoundAction
    | PlaySoundAction
    | RemoveEffectsAction
    | ShearEntityAction
    | SignalAction
    | SpawnEntityAction
    | StartCooldownAction
    | TeleportRandomlyAction;

/** Every `kind` {@link ItemWorldAction} can carry. */
export type ItemWorldActionKind = ItemWorldAction['kind'];

/** Narrows {@link ItemWorldAction} to the one variant with a given `kind`. */
export type ItemWorldActionOf<K extends ItemWorldActionKind> = Extract<ItemWorldAction, { kind: K }>;

/**
 * What an item behavior may ask of the world and do to it.
 *
 * The server implements this once. The queries are expected to be cheap and
 * synchronous: a behavior calls them while deciding, and the engine already
 * holds every answer by the time it dispatches a hook.
 */
export interface WorldActions {
    /** The block at a position, or undefined when the position is unloaded. */
    blockAt(position: BlockPosition): BlockReference | undefined;
    /**
     * A block's hardness, which is Java's `destroySpeed`.
     *
     * The number comes from the per-state property table rather than from
     * anything a pack publishes, so the world owns it. -1 means unbreakable,
     * and 0 means the block breaks instantly, which is why it costs a tool no
     * durability.
     */
    hardnessOf(block: BlockReference): number;
    /** Everything a behavior reads about the entity using the item. */
    stateOf(source: ItemSource): SourceState;
    /**
     * Finds the ammo a shooter fires, Java's `Player.getProjectile`: the off hand, then the main
     * hand, then the inventory in slot order, the first stack whose item is one of `accepted`.
     * Takes one from it unless `keeps` says the shot leaves it, as Infinity and creative do. A
     * creative shooter with none fires a plain arrow.
     *
     * @returns The ammo fired, or undefined when the shooter has none. Absent on a host that
     *   cannot read inventories, which fires without ammo.
     * @javaSee Player.getProjectile
     */
    takeAmmo?(
        source: ItemSource,
        accepted: readonly string[],
        keeps: (identifier: string) => boolean,
        /** Ammo taken only from a hand, as a crossbow takes a firework rocket. */
        heldOnly?: readonly string[]
    ): AmmoStack | undefined;
    /** Everything a behavior reads about the world around it. */
    environment(): EnvironmentState;
    /**
     * The entity an interaction landed on, or undefined when it landed on a
     * block or on nothing.
     *
     * The item hooks carry no entity-interaction hook, because Mojang's
     * `ItemCustomComponent` has none, so a behavior that acts on an entity
     * asks the world for the target instead.
     */
    targetOf(source: ItemSource): ItemSource | undefined;
    /**
     * Boosts the mount the user steers with the item, as Java's `ItemSteerable.boost` does, and
     * says whether it did: only a mount of the kind the item steers, ridden and steered by the
     * user, and not boosting already. Absent where nothing rides.
     *
     * @param item - The steering item, such as `minecraft:carrot_on_a_stick`.
     */
    boostMount?(source: ItemSource, item: string): boolean;
    /**
     * Whether an identifier is in a holder set, which resolves the `#tag`,
     * single and list forms the same way for blocks, items and entities.
     */
    includes(set: HolderSet, member: string): boolean;
    /**
     * What a `minecraft:block_transformer` turns a block into: the axe's
     * stripping, the shovel's path and the hoe's tilling, all one data table.
     *
     * @param face - The clicked face, which an entry's `disallowed_faces` may
     *   refuse: a hoe swung at the underside of dirt tills nothing.
     * @returns The replacement, or undefined when the transformer has no rule
     *   for the block.
     */
    transform(transformer: string, block: BlockReference, face: BlockFace): BlockPlacement | undefined;
    /**
     * Bone meals a block, as Java's `BoneMealItem.useOn` does: the block's own family grows it.
     *
     * @returns True when the block took the bone meal, which spends it even when the block's
     *   grow roll failed; false when the block is no bone meal target.
     *
     * @javaSee BoneMealItem.useOn
     */
    fertilize(block: BlockReference): boolean;
    /**
     * The effects one potion identifier applies.
     *
     * Java keeps its potion table in code rather than data, in `Potions`, so
     * the 47 entries cannot come from this package. The server, which already
     * builds a potion registry for the client, answers instead.
     *
     * @returns The effects, or an empty list for a water bottle and for a
     *   potion the server does not know.
     */
    effectsOf(potion: string): readonly EffectApplication[];
    /** A number in [0, 1), which is every random roll a behavior makes. */
    random(): number;
    /** Whether a target entity accepts a name tag, when the host can answer. */
    canNameEntity?(target: ItemSource): boolean;
    /** Whether a target entity accepts this dye, when the host can answer. */
    canDyeEntity?(target: ItemSource, color: string): boolean;
    /**
     * The nearest structure in a structure tag, when the host has a structure
     * search.
     *
     * Java's `ServerLevel.findNearestMapStructure`, which the eye of ender
     * calls with `#minecraft:eye_of_ender_located` and a hundred chunks. The
     * host decides the radius, because it belongs to the search and not to
     * the item.
     *
     * @param destination - The structure tag in Java's form, such as `#minecraft:eye_of_ender_located`.
     * @param origin - Where to search from, which is where the source stands.
     * @returns The structure's generation point, or undefined when none is in range.
     */
    locate?(destination: string, origin: BlockPosition): BlockPosition | undefined;
    /**
     * The sound event an instrument plays, from its `minecraft:instrument` registry entry, such
     * as `minecraft:item.goat_horn.sound.0` for `minecraft:ponder_goat_horn`. Java keeps the
     * instruments as data, so the server answers rather than the item package.
     *
     * @returns The sound event, or undefined when no instrument has that identifier.
     */
    instrumentSound?(instrument: string): string | undefined;
    /**
     * Places an end crystal when the clicked block and the three-block spawn box are clear.
     *
     * The host owns the block and entity indexes needed to check Java's placement rules. It
     * also starts the dragon respawn sequence when this completes a set of four crystals.
     *
     * @param base - The block the crystal is placed on.
     * @returns Whether the host placed the crystal. A false answer leaves the item stack alone.
     */
    placeEndCrystal?(base: BlockPosition): boolean;
    /**
     * Ties every mob a player leads near a fence to a knot on it, Java's `LeadItem.bindPlayerMobs`.
     *
     * @returns Whether any lead was tied; absent where nothing is leashed.
     * @javaSee LeadItem.bindPlayerMobs
     */
    tieLeashes?(source: ItemSource, fence: BlockPosition): boolean;
    /**
     * Hangs a painting on a block's face, as Java's `HangingEntityItem.useOn` places one: the host
     * draws the picture that fits and places nothing when none does.
     *
     * @param position - The block against the face, where the painting hangs.
     * @param face - The face it hangs on, which is the way it faces.
     * @returns Whether the painting hung. A false answer leaves the item stack alone.
     */
    hangPainting?(position: BlockPosition, face: BlockFace): boolean;
    /**
     * Where the source's view first meets a block, Java's `Item.getPlayerPOVHitResult`: a ray from
     * its eyes along its look, out to its block interaction range, that stops at a block's outline
     * and at the fluids `fluid` names.
     *
     * @returns The hit, or undefined when the ray meets nothing in range. Absent on a host that
     *   cannot trace a view, where an item that needs one keeps to the block a click names.
     * @javaSee Item.getPlayerPOVHitResult
     */
    viewHit?(source: ItemSource, fluid: FluidClip): ViewHit | undefined;
    /**
     * Whether the source's eyes are inside the box of an entity it could pick, grown by that
     * entity's pick radius, which is what stops `BoatItem.use` from putting a boat down. Absent
     * reads as false.
     *
     * @javaSee BoatItem.use
     */
    eyesInEntity?(source: ItemSource): boolean;
    /**
     * Whether a new entity of a type would stand at a position clear of every block's collision
     * shape and every entity that others collide with, Java's `noCollision` for its box.
     * Absent reads as true.
     *
     * @param identifier - The Bedrock entity type, which sets the box.
     * @param position - Where its feet would be.
     * @javaSee CollisionGetter.noCollision(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/AABB;)Z
     */
    entityFits?(identifier: string, position: BlockPosition): boolean;
    /**
     * Puts an item on the entity a use landed on, as Java's `Equippable.equipOnTarget` does: only
     * when the entity can wear it in that slot, the slot is empty and the entity is alive. A wild
     * horse cannot wear a saddle, so it takes none.
     *
     * @returns Whether the entity took the item. A false answer leaves the item stack alone. Absent,
     *   the behavior performs an `equip` action and spends the item.
     * @javaSee Equippable.equipOnTarget
     */
    equipOnTarget?(target: ItemSource, slot: EquipmentSlot, item: ItemStack): boolean;
    /**
     * Whether the host performs an action of this kind, when it can say.
     *
     * `perform` returns nothing, so a host that has not written the system
     * behind a variant can only log and ignore it. A behavior that spends its
     * item on one action asks this first and keeps the item when the answer is
     * no, which is the rule `canPerform` in `behavior.ts` applies. A host that
     * does not answer is taken to perform everything.
     */
    supports?(action: ItemWorldActionKind): boolean;
    /** Does one thing to the world. */
    perform(action: ItemWorldAction): void;
}
