/**
 * Translates Bedrock entity components and entity state into the actor metadata a client renders.
 *
 * Component semantics belong to the data-driven entity runtime, while actor flags are a wire
 * representation. Keeping that translation here lets every entity use the same projection and
 * keeps the store actors independent of individual component names.
 *
 * The projection has two inputs, and each can come from a live entity or from plain data. What
 * the active components decide ({@link ComponentMetadataFacts}) is read from a
 * {@link ComponentView}: the live instance, or the component set a type and its active groups
 * resolve to. What the entity's own state decides ({@link ActorMetadataState}) is plain values:
 * read off the live body, or off the fields the change log carries. A store actor projects from
 * the live entity and the entity replica (`network/replica/EntityReplica.ts`) from the log, with
 * the same {@link projectActorMetadata}.
 */
import { navigationProfile } from '@jsprismarine/entity-goals/navigation/profile';
import type { NavigationSource } from '@jsprismarine/entity-goals/navigation/profile';
import { isRecord } from '@jsprismarine/entities';
import type { EntityPosition } from '@jsprismarine/entities';
import { peekAmount } from '@jsprismarine/entities/components/peek';
import { Vector3 } from '@jsprismarine/math';
import { NBTTagCompound } from '@jsprismarine/nbt';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { FlagType, MetadataFlag } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import type { Metadata } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import { withBoatVariant } from './bedrockBoats';
import { blockStatesOf } from './blockStatesOf';
import type { DataEntity, RiderSeat } from './DataEntity';
import { PLAYER_IDENTIFIER } from '../playerOverlay';
import { EXPERIENCE_ORB_COMPONENT, orbValueOf } from './experienceOrbs';
import { FIREWORKS_ROCKET_COMPONENT, ROCKET_FIREWORKS, rocketAttachedTo, rocketFireworksOf } from './fireworkRockets';
import { addComponentTags } from '../../item/componentTags';

/**
 * The width and the height of a sleeper's box, Java's `LivingEntity.SLEEPING_DIMENSIONS`, which
 * Bedrock Dedicated Server sends a sleeper too.
 * @javaSee LivingEntity.SLEEPING_DIMENSIONS
 * @bdsSee sleep-through-night
 */
const SLEEPING_BOX = 0.2;

/**
 * Where a client draws a firework rocket's model above its feet, which Bedrock Dedicated Server
 * sends every rocket.
 * @bdsSee launch-firework
 */
const ROCKET_DISPLAY_OFFSET = { x: 0, y: 1, z: 0 };

/**
 * The bit of a player's own `PLAYER_FLAGS` that says it sleeps, which Bedrock Dedicated Server
 * sets as it lays the player down and clears as it gets up.
 * @bdsSee sleep-through-night
 */
const PLAYER_FLAG_SLEEP = 2;

/** The end crystal, the one entity that draws a beam at its `BLOCK_TARGET`. */
export const END_CRYSTAL_IDENTIFIER = 'minecraft:ender_crystal';

/**
 * The data id a rider's seat offset goes under. Mojang's protocol documentation lists it as
 * reserved, and Bedrock Dedicated Server sends the seat's offset in it.
 * @bdsSee ride-boat
 */
const SEAT_OFFSET = ActorDataID.RESERVED_056;

/** The `lock_rider_rotation` that locks nothing, the component's default. */
const NO_SEAT_LOCK = 181;

/** One actor flag and the value the component state projects onto it. */
export interface ActorFlagProjection {
    readonly flag: number;
    readonly value: boolean;
}

/** One actor property and its wire type. */
export type ActorPropertyProjection =
    | { readonly kind: 'byte'; readonly id: number; readonly value: number }
    | { readonly kind: 'float'; readonly id: number; readonly value: number }
    | { readonly kind: 'int'; readonly id: number; readonly value: number }
    | { readonly kind: 'long'; readonly id: number; readonly value: bigint }
    | { readonly kind: 'position'; readonly id: number; readonly value: EntityPosition }
    | { readonly kind: 'vector'; readonly id: number; readonly value: EntityPosition }
    /** An item's tag, as the Java components it is written from. */
    | { readonly kind: 'compound'; readonly id: number; readonly value: Readonly<Record<string, unknown>> }
    | { readonly kind: 'string'; readonly id: number; readonly value: string };

/**
 * An active component set, as the projection reads it: a live `EntityInstance`, or the set a type
 * and its active groups resolve to.
 */
export type ComponentView = NavigationSource;

/** The first interaction prompt the data type makes available to a touch-screen client. */
const interactTextOf = (view: ComponentView): string => {
    const rideable = view.componentParams('minecraft:rideable');
    if (isRecord(rideable) && typeof rideable.interactText === 'string') return rideable.interactText;

    const interact = view.componentParams('minecraft:interact');
    if (isRecord(interact) && Array.isArray(interact.interactions)) {
        for (const interaction of interact.interactions) {
            if (isRecord(interaction) && typeof interaction.interactText === 'string') return interaction.interactText;
        }
    }

    const dyeable = view.componentParams('minecraft:is_dyeable');
    return isRecord(dyeable) && typeof dyeable.interactText === 'string' ? dyeable.interactText : '';
};

/** The complete metadata view derived from one live entity. */
export interface ActorMetadataProjection {
    readonly flags: readonly ActorFlagProjection[];
    readonly properties: readonly ActorPropertyProjection[];
}

/**
 * What the active components alone decide about an entity's metadata.
 *
 * Every field here is a pure function of the component set, so it is read once per set and kept
 * until the set changes. The flag values appear in the order {@link projectActorMetadata}
 * writes them.
 */
export interface ComponentMetadataFacts {
    /** The component set these were read from; a different one invalidates them. */
    readonly componentSet: object;
    readonly canClimb: boolean;
    readonly alwaysShowName: boolean;
    readonly canSwim: boolean;
    readonly canFly: boolean;
    readonly canWalk: boolean;
    readonly canPowerJump: boolean;
    readonly canDash: boolean;
    readonly wasdControlled: boolean;
    readonly freeCameraControlled: boolean;
    readonly verticalMovement: boolean;
    readonly fireImmune: boolean;
    readonly outOfControl: boolean;
    readonly affectedByGravity: boolean;
    readonly hasCollision: boolean;
    readonly collidable: boolean;
    readonly ignited: boolean;
    readonly powered: boolean;
    readonly saddled: boolean;
    readonly chested: boolean;
    readonly illagerCaptain: boolean;
    readonly shaking: boolean;
    readonly hiddenWhenInvisible: boolean;
    readonly stackable: boolean;
    readonly pregnant: boolean;
    readonly stunned: boolean;
    readonly bodyFollowsHead: boolean;
    readonly bodyBlocked: boolean;
    readonly uniformAirDrag: boolean;
    readonly rendersWhenInvisible: boolean;
    readonly axisAligned: boolean;
    readonly lockedToVehicle: boolean;
    readonly legacyFriction: boolean;
    readonly tamed: boolean;
    readonly baby: boolean;
    readonly sheared: boolean;
    readonly scale: number;
    readonly interactText: string;
    readonly componentColor: unknown;
    readonly color2: unknown;
    readonly variant: unknown;
    readonly markVariant: unknown;
    readonly skinId: unknown;
    readonly fallingBlock: boolean;
    readonly experienceOrb: boolean;
    readonly fireworkRocket: boolean;
}

const componentFactsByView = new WeakMap<ComponentView, ComponentMetadataFacts>();

/**
 * The component-derived metadata facts of a component set, read again only when the set changed.
 * @param view - The live instance, or a component set resolved from a type and its groups.
 */
export const componentMetadataFacts = (view: ComponentView): ComponentMetadataFacts => {
    const componentSet = view.componentSetToken;
    const cached = componentFactsByView.get(view);
    if (cached?.componentSet === componentSet) return cached;

    const navigation = navigationProfile(view);
    const physics = view.componentParams('minecraft:physics');
    const nameable = view.componentParams('minecraft:nameable');
    const scale = view.componentParams('minecraft:scale');
    const has = (name: string): boolean => view.hasComponent(name);
    const facts: ComponentMetadataFacts = {
        componentSet,
        canClimb: navigation.canClimbLadders === true,
        alwaysShowName: isRecord(nameable) && nameable.alwaysShow === true,
        canSwim:
            navigation.canSwim || navigation.canFloat || navigation.isAmphibious || has('minecraft:behavior.float'),
        canFly: navigation.canFly,
        canWalk: navigation.canWalk,
        canPowerJump: has('minecraft:can_power_jump'),
        canDash: has('minecraft:dash_action'),
        wasdControlled: has('minecraft:input_ground_controlled'),
        freeCameraControlled: has('minecraft:free_camera_controlled'),
        verticalMovement: has('minecraft:vertical_movement_action'),
        fireImmune: has('minecraft:fire_immune'),
        outOfControl: has('minecraft:out_of_control'),
        affectedByGravity: isRecord(physics) && physics.hasGravity === true,
        hasCollision: !isRecord(physics) || physics.hasCollision !== false,
        collidable: has('minecraft:is_collidable'),
        ignited: has('minecraft:is_ignited'),
        powered: has('minecraft:is_charged'),
        saddled: has('minecraft:is_saddled'),
        chested: has('minecraft:is_chested'),
        illagerCaptain: has('minecraft:is_illager_captain'),
        shaking: has('minecraft:is_shaking'),
        hiddenWhenInvisible: has('minecraft:is_hidden_when_invisible'),
        stackable: has('minecraft:is_stackable'),
        pregnant: has('minecraft:is_pregnant'),
        stunned: has('minecraft:is_stunned'),
        bodyFollowsHead: has('minecraft:body_rotation_always_follows_head'),
        bodyBlocked: has('minecraft:body_rotation_blocked'),
        uniformAirDrag: has('minecraft:uses_uniform_air_drag'),
        rendersWhenInvisible: has('minecraft:renders_when_invisible'),
        axisAligned: has('minecraft:rotation_axis_aligned'),
        lockedToVehicle: has('minecraft:rotation_locked_to_vehicle'),
        legacyFriction: has('minecraft:uses_legacy_friction'),
        tamed: has('minecraft:is_tamed'),
        baby: has('minecraft:is_baby'),
        sheared: has('minecraft:is_sheared'),
        scale: typeof scale === 'number' ? scale : 1,
        interactText: interactTextOf(view),
        componentColor: view.componentParams('minecraft:color'),
        color2: view.componentParams('minecraft:color2'),
        variant: view.componentParams('minecraft:variant'),
        markVariant: view.componentParams('minecraft:mark_variant'),
        skinId: view.componentParams('minecraft:skin_id'),
        fallingBlock: has('jsprismarine:falling_block'),
        experienceOrb: has(EXPERIENCE_ORB_COMPONENT),
        fireworkRocket: has(FIREWORKS_ROCKET_COMPONENT)
    };
    componentFactsByView.set(view, facts);
    return facts;
};

/**
 * What an entity's own state decides about its metadata, as plain values.
 *
 * A store actor reads it off the live body ({@link actorMetadataStateOf}); the entity replica
 * reads it off the fields the change log carries. Either way {@link projectActorMetadata} turns
 * it into the same projection.
 */
export interface ActorMetadataState {
    readonly onFire: boolean;
    readonly inWater: boolean;
    readonly fuseTicks: number | undefined;
    /** A trader's level, from zero, or undefined for one that has drawn no offers. */
    readonly tradeTier?: number;
    /** The bed the entity lies in, by its block, or undefined while it is up. */
    readonly sleepingPos?: { readonly x: number; readonly y: number; readonly z: number };
    /** Whether the entity is a player, whose own flags carry the sleep a second time. */
    readonly player?: boolean;
    readonly owned: boolean;
    readonly leashHolderId: number | undefined;
    readonly nameTag: string | undefined;
    readonly color: number | undefined;
    readonly beamX: number | undefined;
    readonly beamY: number | undefined;
    readonly beamZ: number | undefined;
    /** Whether the entity is an end crystal, which is sent the zero beam target when it has none. */
    readonly endCrystal?: boolean;
    readonly showBottom: boolean;
    /** Whether the entity makes no sound, Java's `Silent`, which Bedrock's `SILENT` flag shows. */
    readonly silent?: boolean;
    /** The `block` its spawn data names, which only a falling block shows. */
    readonly spawnBlock: unknown;
    /** The `states` its spawn data gives that block, which a falling stalactite needs shown. */
    readonly spawnBlockStates?: unknown;
    /** The points each of its orbs is worth, which only an experience orb shows; 0 when absent. */
    readonly orbValue?: number;
    /** How far a shulker's shell is open, from 0 to 100, for an entity with `minecraft:peek`. */
    readonly peek?: number;
    /** The `minecraft:fireworks` its spawn data gives it, which only a firework rocket shows. */
    readonly fireworks?: Readonly<Record<string, unknown>> | undefined;
    /** The entity a firework rocket rides along with, by runtime id. */
    readonly attachedTo?: number | undefined;
    /** The seat the entity last sat in, which a Bedrock client keeps once it gets off. */
    readonly seat?: RiderSeat | undefined;
    /** Whether a player steers the entity, which a mount's `WASD_CONTROLLED` waits for. */
    readonly steered: boolean;
    /** Whether a horse stands on its hind legs. */
    readonly standing: boolean;
    /** Whether a camel waits out the cooldown of its last dash. */
    readonly dashCoolingDown: boolean;
}

/**
 * Reads the state half of an entity's metadata projection off the live entity.
 * @param leashHolderId - Runtime id of the entity holding this entity's leash, when one is loaded.
 */
export const actorMetadataStateOf = (entity: DataEntity, leashHolderId?: number): ActorMetadataState => {
    const { body } = entity;
    const beam = body.beamTarget;
    return {
        onFire: body.fireTicks > 0,
        inWater: body.conditions.has('in_water'),
        fuseTicks: body.fuseTicks,
        tradeTier: body.tradeTier,
        ...(body.sleepingPos === undefined ? {} : { sleepingPos: body.sleepingPos }),
        player: entity.identifier === PLAYER_IDENTIFIER,
        owned: body.owner !== undefined,
        leashHolderId,
        nameTag: body.nameTag,
        color: body.color,
        beamX: beam === undefined ? undefined : Math.floor(beam.x),
        beamY: beam === undefined ? undefined : Math.floor(beam.y),
        beamZ: beam === undefined ? undefined : Math.floor(beam.z),
        endCrystal: entity.identifier === END_CRYSTAL_IDENTIFIER,
        showBottom: body.showBottom !== false,
        silent: body.silent,
        spawnBlock: entity.spawnData?.['block'],
        spawnBlockStates: entity.spawnData?.['states'],
        orbValue: orbValueOf(entity.spawnData),
        peek: peekAmount(entity.instance),
        fireworks: rocketFireworksOf(entity.spawnData),
        attachedTo: rocketAttachedTo(entity),
        seat: body.seat,
        steered: body.steeredBy !== undefined,
        standing: body.standTicks > 0,
        dashCoolingDown: body.dashCooldown > 0
    };
};

/**
 * Projects the active entity definition and runtime state into client-facing metadata.
 *
 * These are component-to-protocol mappings, shared by every entity with the same active data.
 * New component metadata belongs in this projection rather than in per-entity body code. What the
 * components alone decide is read once per component set; only the entity's own state is read here.
 *
 * @param leashHolderId - Runtime id of the entity holding this entity's leash, when one is loaded.
 */
export const actorMetadataProjection = (entity: DataEntity, leashHolderId?: number): ActorMetadataProjection =>
    projectActorMetadata(
        withBoatVariant(entity.identifier, entity.spawnData?.['variant'], componentMetadataFacts(entity.instance)),
        actorMetadataStateOf(entity, leashHolderId)
    );

/**
 * The projection of one component set and one entity state, from plain values alone.
 * @param facts - What the active components decide.
 * @param state - What the entity's own state decides.
 */
export const projectActorMetadata = (
    facts: ComponentMetadataFacts,
    state: ActorMetadataState
): ActorMetadataProjection => {
    const { leashHolderId } = state;
    const color = state.color ?? facts.componentColor;
    const flags: ActorFlagProjection[] = [
        { flag: ActorFlags.CANCLIMB, value: facts.canClimb },
        { flag: ActorFlags.ALWAYS_SHOW_NAME, value: facts.alwaysShowName },
        { flag: MetadataFlag.ONFIRE, value: state.onFire },
        { flag: ActorFlags.CANSWIM, value: facts.canSwim },
        { flag: ActorFlags.CANFLY, value: facts.canFly },
        { flag: ActorFlags.CANWALK, value: facts.canWalk },
        { flag: ActorFlags.CAN_POWER_JUMP, value: facts.canPowerJump },
        { flag: ActorFlags.CAN_DASH, value: facts.canDash },
        // Set only while a player steers it: a saddled horse with nobody on it has the flag clear.
        // @bdsSee ride-horse
        { flag: ActorFlags.WASD_CONTROLLED, value: facts.wasdControlled && state.steered },
        { flag: ActorFlags.WASD_FREE_CAMERA_CONTROLLED, value: facts.freeCameraControlled },
        { flag: ActorFlags.CAN_USE_VERTICAL_MOVEMENT_ACTION, value: facts.verticalMovement },
        { flag: ActorFlags.FIRE_IMMUNE, value: facts.fireImmune },
        { flag: ActorFlags.OUT_OF_CONTROL, value: facts.outOfControl },
        { flag: ActorFlags.SWIMMING, value: facts.canSwim && state.inWater },
        { flag: MetadataFlag.AFFECTED_BY_GRAVITY, value: facts.affectedByGravity },
        { flag: MetadataFlag.HAS_COLLISION, value: facts.hasCollision },
        { flag: ActorFlags.COLLIDABLE, value: facts.collidable },
        { flag: MetadataFlag.IGNITED, value: state.fuseTicks !== undefined || facts.ignited },
        { flag: ActorFlags.POWERED, value: facts.powered },
        { flag: ActorFlags.SADDLED, value: facts.saddled },
        { flag: ActorFlags.LEASHED, value: leashHolderId !== undefined },
        { flag: ActorFlags.CHESTED, value: facts.chested },
        { flag: ActorFlags.IS_ILLAGER_CAPTAIN, value: facts.illagerCaptain },
        { flag: ActorFlags.SHAKING, value: facts.shaking },
        { flag: ActorFlags.HIDDEN_WHEN_INVISIBLE, value: facts.hiddenWhenInvisible },
        { flag: ActorFlags.STACKABLE, value: facts.stackable },
        { flag: ActorFlags.IS_PREGNANT, value: facts.pregnant },
        { flag: ActorFlags.STUNNED, value: facts.stunned },
        { flag: ActorFlags.BODY_ROTATION_ALWAYS_FOLLOWS_HEAD, value: facts.bodyFollowsHead },
        { flag: ActorFlags.BODY_ROTATION_BLOCKED, value: facts.bodyBlocked },
        { flag: ActorFlags.USES_UNIFORM_AIR_DRAG, value: facts.uniformAirDrag },
        { flag: ActorFlags.RENDERS_WHEN_INVISIBLE, value: facts.rendersWhenInvisible },
        { flag: ActorFlags.ROTATION_AXIS_ALIGNED, value: facts.axisAligned },
        { flag: ActorFlags.ROTATION_LOCKED_TO_VEHICLE, value: facts.lockedToVehicle },
        { flag: ActorFlags.USES_LEGACY_FRICTION, value: facts.legacyFriction },
        { flag: ActorFlags.TAMED, value: state.owned || facts.tamed },
        { flag: ActorFlags.BABY, value: facts.baby },
        { flag: ActorFlags.SHEARED, value: facts.sheared },
        // Java's DATA_SHOW_BOTTOM defaults to true, so an unset record keeps the end
        // crystal's base plate; only the crystal's render controller reads the flag.
        { flag: ActorFlags.SHOW_BOTTOM, value: state.showBottom },
        { flag: ActorFlags.SILENT, value: state.silent === true },
        { flag: ActorFlags.SLEEPING, value: state.sleepingPos !== undefined },
        // A horse rears for as long as it stands, and a camel shows its dash's cooldown from the
        // dash until it can dash again.
        // @bdsSee rear-horse
        // @bdsSee dash-camel
        { flag: ActorFlags.STANDING, value: state.standing },
        { flag: ActorFlags.HAS_DASH_COOLDOWN, value: state.dashCoolingDown }
    ];
    const properties: ActorPropertyProjection[] = [
        { kind: 'float', id: MetadataFlag.SCALE, value: facts.scale },
        { kind: 'int', id: MetadataFlag.FUSE_TIME, value: state.fuseTicks ?? 0 },
        { kind: 'long', id: MetadataFlag.ENTITY_LEAD_HOLDER_ID, value: BigInt(leashHolderId ?? -1) },
        { kind: 'string', id: MetadataFlag.NAMETAG, value: state.nameTag ?? '' },
        { kind: 'string', id: ActorDataID.INTERACT_TEXT, value: facts.interactText }
    ];
    // A sleeper lies in its bed's block, in the 0.2 by 0.2 box Java's `SLEEPING_DIMENSIONS` gives
    // it, and a player says so again in its own flags. The box goes out only while it sleeps: the
    // type's own box is written under every projection, and stands again once this is gone.
    if (state.sleepingPos !== undefined) {
        const { x, y, z } = state.sleepingPos;
        properties.push(
            { kind: 'position', id: ActorDataID.BED_POSITION, value: { x, y, z } },
            { kind: 'float', id: MetadataFlag.BOUNDINGBOX_WIDTH, value: SLEEPING_BOX },
            { kind: 'float', id: MetadataFlag.BOUNDINGBOX_HEIGHT, value: SLEEPING_BOX }
        );
    }
    if (state.player === true)
        properties.push({
            kind: 'byte',
            id: ActorDataID.PLAYER_FLAGS,
            value: state.sleepingPos === undefined ? 0 : PLAYER_FLAG_SLEEP
        });

    // A villager's level, which a Bedrock client draws the badge on its belt from.
    if (state.tradeTier !== undefined)
        properties.push({ kind: 'int', id: ActorDataID.TRADE_TIER, value: state.tradeTier });

    // The client draws an end crystal's beam at the BLOCK_TARGET block and treats the zero
    // position as no beam. It keeps the last target it was sent when the key drops out, so a
    // crystal whose beam is cleared is sent the zero position rather than no key.
    if (state.beamX !== undefined && state.beamY !== undefined && state.beamZ !== undefined) {
        properties.push({
            kind: 'position',
            id: ActorDataID.BLOCK_TARGET,
            value: { x: state.beamX, y: state.beamY, z: state.beamZ }
        });
    } else if (state.endCrystal === true) {
        properties.push({ kind: 'position', id: ActorDataID.BLOCK_TARGET, value: { x: 0, y: 0, z: 0 } });
    }

    // Where a rider sits and how its seat turns it, which a Bedrock client places its rider by.
    // Bedrock Dedicated Server leaves them as they were once the rider gets off.
    // @bdsSee ride-boat
    if (state.seat !== undefined) {
        const { offset, lockDegrees, rotationDegrees } = state.seat;
        properties.push(
            { kind: 'vector', id: SEAT_OFFSET, value: offset },
            { kind: 'byte', id: ActorDataID.SEAT_LOCK_PASSENGER_ROTATION, value: lockDegrees < NO_SEAT_LOCK ? 1 : 0 },
            { kind: 'float', id: ActorDataID.SEAT_LOCK_PASSENGER_ROTATION_DEGREES, value: lockDegrees },
            { kind: 'byte', id: ActorDataID.SEAT_ROTATION_OFFSET, value: rotationDegrees === null ? 0 : 1 },
            { kind: 'float', id: ActorDataID.SEAT_ROTATION_OFFSET_DEGREES, value: rotationDegrees ?? 0 }
        );
    }

    if (typeof color === 'number') properties.push({ kind: 'byte', id: MetadataFlag.COLOR, value: color });
    if (state.peek !== undefined) properties.push({ kind: 'byte', id: ActorDataID.PEEK_ID, value: state.peek });
    if (typeof facts.color2 === 'number')
        properties.push({ kind: 'byte', id: ActorDataID.COLOR_2_INDEX, value: facts.color2 });

    // The client sizes an orb's sprite by its value, as Java's `ExperienceOrb.getIcon` does.
    if (facts.experienceOrb)
        properties.push({ kind: 'int', id: MetadataFlag.EXPERIENCE_VALUE, value: state.orbValue ?? 0 });

    // A rocket's item tag, which the client draws its burst from, where its model sits, and the
    // entity it rides with or -1, as Bedrock Dedicated Server sends every rocket.
    if (facts.fireworkRocket) {
        properties.push(
            {
                kind: 'compound',
                id: ActorDataID.DISPLAY_TILE_RUNTIME_ID,
                value: state.fireworks === undefined ? {} : { [ROCKET_FIREWORKS]: state.fireworks }
            },
            { kind: 'vector', id: ActorDataID.DISPLAY_OFFSET, value: ROCKET_DISPLAY_OFFSET },
            { kind: 'long', id: ActorDataID.CUSTOM_DISPLAY, value: BigInt(state.attachedTo ?? -1) }
        );
    }

    if (facts.fallingBlock) {
        const block = state.spawnBlock;
        if (typeof block === 'string') {
            const runtimeId =
                BlockRuntimeIds.tryGetByState(block, blockStatesOf(state.spawnBlockStates)) ??
                BlockRuntimeIds.tryGetByName(block);
            if (runtimeId !== null) properties.push({ kind: 'int', id: MetadataFlag.VARIANT, value: runtimeId });
        }
    } else if (typeof facts.variant === 'number') {
        properties.push({ kind: 'int', id: MetadataFlag.VARIANT, value: facts.variant });
    }

    // A villager's outfit is two numbers on top of its profession: the biome skin the client
    // reads as `mark_variant`, and the skin it was given at spawn. Without them every villager
    // wears the plains clothes of an unskilled one.
    if (typeof facts.markVariant === 'number')
        properties.push({ kind: 'int', id: ActorDataID.MARK_VARIANT, value: facts.markVariant });
    if (typeof facts.skinId === 'number')
        properties.push({ kind: 'int', id: ActorDataID.SKIN_ID, value: facts.skinId });

    return { flags, properties };
};

/** Applies one translated metadata view to the network-facing entity body. */
export const applyActorMetadataProjection = (
    body: { readonly metadata: Metadata },
    projection: ActorMetadataProjection
): void => {
    for (const { flag, value } of projection.flags) body.metadata.setGenericFlag(flag, value);
    for (const property of projection.properties) {
        if (property.kind === 'byte') body.metadata.setPropertyValue(property.id, FlagType.BYTE, property.value);
        else if (property.kind === 'float') body.metadata.setFloat(property.id, property.value);
        else if (property.kind === 'int') body.metadata.setInt(property.id, property.value);
        else if (property.kind === 'long') body.metadata.setLong(property.id, property.value);
        else if (property.kind === 'position')
            body.metadata.setPropertyValue(
                property.id,
                FlagType.POSITION,
                new Vector3(property.value.x, property.value.y, property.value.z)
            );
        else if (property.kind === 'vector')
            body.metadata.setPropertyValue(
                property.id,
                FlagType.VECTOR,
                new Vector3(property.value.x, property.value.y, property.value.z)
            );
        else if (property.kind === 'compound') {
            const tag = new NBTTagCompound('');
            addComponentTags(tag, property.value);
            body.metadata.setPropertyValue(property.id, FlagType.ITEM, tag);
        } else body.metadata.setString(property.id, property.value);
    }
};

/** Whether a translated actor metadata view changed since the last write. */
export const sameActorMetadataProjection = (
    left: ActorMetadataProjection | undefined,
    right: ActorMetadataProjection
): boolean => {
    if (
        left === undefined ||
        left.flags.length !== right.flags.length ||
        left.properties.length !== right.properties.length
    )
        return false;

    return (
        left.flags.every((entry, index) => {
            const next = right.flags[index];
            return next !== undefined && entry.flag === next.flag && entry.value === next.value;
        }) &&
        left.properties.every((entry, index) => {
            const next = right.properties[index];
            if (next === undefined || entry.kind !== next.kind || entry.id !== next.id) return false;
            if (
                (entry.kind === 'position' && next.kind === 'position') ||
                (entry.kind === 'vector' && next.kind === 'vector')
            )
                return (
                    entry.value.x === next.value.x && entry.value.y === next.value.y && entry.value.z === next.value.z
                );
            // The components come from the spawn data, which never changes, so the same component
            // record is the same tag; the record around it is built anew by each projection.
            if (entry.kind === 'compound' && next.kind === 'compound')
                return Object.keys({ ...entry.value, ...next.value }).every(
                    (component) => entry.value[component] === next.value[component]
                );
            return entry.value === next.value;
        })
    );
};
