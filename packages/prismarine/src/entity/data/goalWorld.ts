/**
 * The two seams `@jsprismarine/entity-goals` needs, over one live entity.
 *
 * `EntityActuator` is the body: where it is, where it is going and where it is
 * looking. `GoalWorld` is everything else the 170 goals reach for - other
 * mobs, items on the ground, blocks, combat, riding, breeding and trade.
 *
 * `GoalWorld`'s members are all optional by design, and a goal whose world
 * cannot answer one refuses to start rather than throwing. This host answers
 * all of them, which is what {@link goalWorldOf}'s `Required<GoalWorld>`
 * return type pins: a member added to the seam stops this file compiling
 * until the runtime can answer it, rather than quietly putting 52 goals to
 * sleep.
 */
import { canEntityAttack, canEntityAttackView, isShareablesParams } from '@jsprismarine/entities';
import { removedBlockOf } from '@jsprismarine/block-behaviors/rules/fluid';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';
import type { EntityActuator, EntityPosition, FilterEntityView } from '@jsprismarine/entities';
import type { GoalDamage, GoalItem, GoalMob, GoalWorld } from '@jsprismarine/entity-goals';

import { itemOfDrop } from '../../inventory/persistence';
import { isDay } from '../../world/DayCycle';
import { MOB_EQUIPMENT_SLOTS } from '../equipment';
import type { ContentEntity } from '../../content/world/adapter';
import { EYE_HEIGHT } from '../playerEyes';
import type { DataEntity, MobBody } from './DataEntity';
import { PLAYER_BOX } from './facts';
import { isReadyToBreed } from './breeding';
import { distance, squaredDistance } from './DataEntity';
import { countIn, identifiersIn } from './mobInventory';
import { doorBreakEvents, removeDoor, setDoorOpen } from './doors';
import type { LevelEventSink } from './doors';

import { javaBlockTagsForBedrock } from '../../content/javaTags';
import { blockPositionOf, entityEyePosition } from './position';
import { controlledVehicleOf } from './riderControl';
import type { EntityScene } from './scene';
import { canTargetPlayer } from './playerTargets';
import { clientOwnsMovement } from '../playerOverlay';

/**
 * How far Java's `LivingEntity.hasLineOfSight` looks, in blocks.
 *
 * @javaSource LivingEntity.hasLineOfSight(Lnet/minecraft/world/entity/Entity;)Z
 */
const LINE_OF_SIGHT_REACH = 128;

/** The dimension whose dragon fight counts crystals. */
const END_DIMENSION = 'minecraft:the_end';

/** The crystals the fight counts. */
const END_CRYSTAL = 'minecraft:ender_crystal';

/**
 * How far from the fight's origin a crystal still stands on one of the pillars: the pillar ring's
 * radius of 42 and the widest pillar's radius of 5.
 */
const CRYSTAL_RING_REACH = 47;

/**
 * Where a dragon's fight is centered: the `fight_origin` its spawn recorded, or the world origin,
 * which is Java's default `fightOrigin` and where the End's fight always is.
 */
const fightOriginOf = (data: Readonly<Record<string, unknown>> | undefined): EntityPosition => {
    const origin = data?.['fight_origin'];
    if (Array.isArray(origin)) {
        const [x, y, z] = origin;
        if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number') return { x, y, z };
    }
    return { x: 0, y: 0, z: 0 };
};

/** The reach of a melee swing, in blocks, which is Java's base attack range. */
const MELEE_REACH = 3;

/** The result of one observer's ray to one target during the current AI step. */
interface CachedLineOfSight {
    readonly from: EntityPosition;
    readonly to: EntityPosition;
    readonly blockRevision: number;
    readonly visible: boolean;
}

/** Whether two ray endpoints still describe the same geometry. */
const samePosition = (left: EntityPosition, right: EntityPosition): boolean =>
    left.x === right.x && left.y === right.y && left.z === right.z;

/** Reuses read-through goal views without tying an entity to another runtime's scene. */
const goalMobViews = new WeakMap<EntityScene, WeakMap<DataEntity, GoalMob>>();

/** The item identifiers an entity carries in its `inventory` container, one per item. */
const carriedIdentifiersOf = (body: MobBody): readonly string[] => identifiersIn(body.inventory.container('inventory'));

/** The identifier of what an entity holds in its main hand. */
const heldIdentifierOf = (body: MobBody): string | undefined => body.inventory.equipment('mainhand')?.getName();

/** One live entity as a goal sees another. */
export const goalMobOf = (entity: DataEntity, scene: EntityScene): GoalMob => {
    let sceneViews = goalMobViews.get(scene);
    if (sceneViews === undefined) {
        sceneViews = new WeakMap();
        goalMobViews.set(scene, sceneViews);
    }

    const existing = sceneViews.get(entity);
    if (existing !== undefined) return existing;

    const view: GoalMob = {
        id: entity.id,
        position: () => entity.position,
        lookPosition: () => entityEyePosition(entity.position, entity.facts.box.height),
        view: (): FilterEntityView => entity.instance.filterContext().self,
        identifier: () => entity.identifier,
        heldItem: () => heldIdentifierOf(entity.body),
        inventory: () => carriedIdentifiersOf(entity.body),
        shareInventory: () => carriedIdentifiersOf(entity.body),
        shareables: () => {
            const rules = entity.instance.componentParams('minecraft:shareables');
            return isShareablesParams(rules) ? rules : undefined;
        },
        health: () => entity.instance.attributes.get('health')?.current,
        size: () => entity.facts.box,
        // Through `mobById` rather than `byId`, because a target is as often a player as a mob
        // and the two live in different indexes.
        target: () => (entity.target === undefined ? undefined : scene.mobById(entity.target)),
        school: () => entity.body.school,
        lastDamager: () => {
            const last = entity.body.damage.last()?.sourceId;
            return last === undefined ? undefined : scene.mobById(last);
        },
        owner: () => (entity.body.owner === undefined ? undefined : scene.mobById(entity.body.owner)),
        ...scene.combatOf(entity.id)
    };
    sceneViews.set(entity, view);
    return view;
};

/**
 * The movement and look control one entity's goals drive.
 *
 * Built over the body rather than over the entity, because a goal component
 * builds its `GoalSupport` while the `EntityInstance` is still being
 * constructed and reads the actuator there and then. The body exists first.
 */
export const actuatorOf = (body: MobBody, scene: EntityScene): EntityActuator => ({
    position: () => body.position,
    width: () => (controlledVehicleOf(body, scene)?.body ?? body).facts.box.width,
    movementSpeed: () => (controlledVehicleOf(body, scene)?.body ?? body).movement,
    // A rider that steers its mount walks the mount, as Java's `Mob.getNavigation` hands a rider
    // its controlled vehicle's navigation.
    moveTo: (position, speedMultiplier) =>
        (controlledVehicleOf(body, scene)?.body ?? body).moveTo(position, speedMultiplier),
    stopMoving: () => (controlledVehicleOf(body, scene)?.body ?? body).stopMoving(),
    lookAt: (position) => body.lookAt(position),
    jump: () => body.jump(),
    randomTarget: (xzDistance, yDistance) => randomTarget(body.position, scene, xzDistance, yDistance),
    nearestPlayer: (maxDistance) => nearestPlayerTo(body.position, scene, maxDistance)?.position,
    randomPosition: (center, xDistance, yDistance, zDistance) =>
        randomPosition(center, scene, xDistance, yDistance, zDistance),
    targetPosition: () => (body.target === undefined ? undefined : scene.mobById(body.target)?.position()),
    teleportTo: (position) => body.teleportTo(position)
});

/** A reachable position in the box around a point, drawn from the world's own random source. */
const randomTarget = (
    here: EntityPosition,
    scene: EntityScene,
    xzDistance: number,
    yDistance: number
): EntityPosition | undefined => {
    return randomPosition(here, scene, xzDistance, yDistance, xzDistance);
};

/** A reachable position in a rectangular box around a point. */
const randomPosition = (
    center: EntityPosition,
    scene: EntityScene,
    xDistance: number,
    yDistance: number,
    zDistance: number
): EntityPosition | undefined => {
    const random = scene.world.random;
    for (let attempt = 0; attempt < RANDOM_TARGET_ATTEMPTS; attempt += 1) {
        const candidate = {
            x: Math.floor(center.x) + Math.round((random.nextFloat() * 2 - 1) * xDistance) + 0.5,
            y: Math.floor(center.y) + Math.round((random.nextFloat() * 2 - 1) * yDistance),
            z: Math.floor(center.z) + Math.round((random.nextFloat() * 2 - 1) * zDistance) + 0.5
        };
        if (scene.navigation().isPassable(candidate)) return candidate;
    }
    return undefined;
};

/** How many positions a random walk draws before giving up, as Java's `RandomPos` does. */
const RANDOM_TARGET_ATTEMPTS = 10;

/** Looks up a player without rebuilding or scanning the host list when an index exists. */
const playerById = (scene: EntityScene, id: number) => {
    const indexed = scene.host.playerById;
    return indexed === undefined ? scene.host.players().find((player) => player.id === id) : indexed(id);
};

/** The nearest player within a distance, or undefined when there is none. */
const nearestPlayerTo = (here: EntityPosition, scene: EntityScene, maxDistance: number) => {
    let nearest: { position: EntityPosition; away: number } | undefined;
    for (const player of scene.host.players()) {
        const away = distance(here, player.position);
        if (away > maxDistance) continue;
        if (nearest === undefined || away < nearest.away) nearest = { position: player.position, away };
    }
    return nearest;
};

/** Bedrock's cave vine blocks, which name a vine by its berries rather than by whether it is the tip. */
const CAVE_VINES: ReadonlySet<string> = new Set([
    'minecraft:cave_vines',
    'minecraft:cave_vines_body_with_berries',
    'minecraft:cave_vines_head_with_berries'
]);

/**
 * Builds the world seam for one entity's goals.
 *
 * Over the body rather than the entity, for the same reason the actuator is:
 * `GoalSupport` holds the world it was handed, and it is built while the
 * `EntityInstance` is still being constructed.
 */
export const goalWorldOf = (entity: MobBody, scene: EntityScene): Required<GoalWorld> => {
    const sightByTarget = new Map<GoalMob['id'], CachedLineOfSight>();
    // Read on the first sight check, not here: a mob restored with its chunk is built before its
    // world has finished enabling, and the world answers nothing until then.
    let sightStep: number | undefined;
    const levelEvent: LevelEventSink = (at, event, data) => scene.host.levelEvent?.(at, event, data);

    return {
        navigation: () => scene.navigation(),
        gameRule: (name) => scene.world.level.gameRule(name),
        javaDataVersion: () => scene.world.level.javaDataVersion,
        // FleeSunGoal's bytecode checks this before drawing. The vanilla
        // Overworld clock's bright interval is the daytime interval here.
        isBrightOutside: () =>
            scene.world.level.hasSkyLight &&
            scene.world.level.hasFixedTime !== true &&
            isDay(scene.world.level.dayTime()),
        // Players among them, because `nearest_attackable_target` searches this list and 49
        // vanilla entities use it with an `is_family: player` entry. Java's
        // `NearestAttackableTargetGoal` searches `LivingEntity`, which is players included;
        // `players` stays as the player-only list the tempt and follow goals ask for.
        mobs: (radius, families) => {
            const here = entity.position;
            const found: Ranked[] = [];
            for (const other of scene.near(here, radius, families)) {
                // A player is appended below, as the host's, whose view knows its game mode.
                if (
                    other.id === entity.id ||
                    clientOwnsMovement(other.identifier) ||
                    (families !== undefined && !other.instance.hasAnyFamily(families))
                )
                    continue;
                found.push({ mob: goalMobOf(other, scene), away: squaredDistance(here, other.position) });
            }
            if (families === undefined || PLAYER_FAMILIES.some((family) => families.includes(family)))
                appendPlayers(found, here, radius, scene);
            return nearestFirst(found);
        },
        isAttackable: (mob) => {
            if (mob.identifier?.() === 'minecraft:player' && typeof mob.id === 'number') {
                const player = playerById(scene, mob.id);
                const attacker = scene.byId(entity.id);
                return (
                    canTargetPlayer(player, scene.world.level) &&
                    attacker !== undefined &&
                    canEntityAttackView(attacker.instance, mob.view())
                );
            }

            if (typeof mob.id !== 'number') return true;
            const target = scene.byId(mob.id);
            const attacker = scene.byId(entity.id);
            return (
                target === undefined || attacker === undefined || canEntityAttack(attacker.instance, target.instance)
            );
        },
        players: (radius) => {
            const found: Ranked[] = [];
            appendPlayers(found, entity.position, radius, scene);
            return nearestFirst(found);
        },
        items: (radius) => scene.items(entity.position, radius),
        blocks: (query) => scene.blocks(entity.position, query),
        poi: (kind, radius) => scene.poi(kind, entity.position, radius),
        damagers: (): readonly GoalDamage[] =>
            entity.damage.records().map((record) => ({
                mob: record.sourceId === undefined ? undefined : scene.mobById(record.sourceId),
                cause: record.cause,
                total: record.total
            })),
        lastPusher: () => (entity.lastPusher === undefined ? undefined : scene.mobById(entity.lastPusher)),
        owner: () => (entity.owner === undefined ? undefined : scene.mobById(entity.owner)),
        vehicle: () => scene.vehicleOf(entity),
        riders: () => scene.ridersOf(entity),
        target: () => (entity.target === undefined ? undefined : scene.mobById(entity.target)),
        setTarget: (mob) => {
            entity.target = typeof mob?.id === 'number' ? mob.id : undefined;
        },
        school: () => entity.school,
        setTargetOf: (mob, target) => {
            const other = typeof mob.id === 'number' ? scene.byId(mob.id) : undefined;
            if (other !== undefined && typeof target.id === 'number') other.target = target.id;
        },
        home: () => entity.home,
        setHome: (position) => {
            entity.home = position;
        },
        attack: (mob, damage) => scene.attack(entity, mob, damage),
        shoot: (mob, projectile) => scene.shoot(entity, mob, projectile),
        knockback: (mob, horizontal, vertical) => scene.knockback(entity, mob, horizontal, vertical),
        pushMob: (mob, velocity) => scene.pushMob(entity, mob, velocity),
        push: (velocity) => entity.push(velocity),
        explode: () => scene.explode(entity),
        teleportTo: (position) => entity.teleportTo(position),
        removeSelf: () => scene.remove(entity.id, 'death_behavior'),
        mount: (mob) => scene.mount(entity, mob),
        dismount: () => scene.dismount(entity),
        ejectRiders: () => scene.ejectRiders(entity),
        tameBy: (player) => scene.tameMount(entity, player),
        makeMad: () => scene.makeMad(entity),
        pickUp: (item, count, options) => scene.pickUp(entity, item, count, options),
        canPickUpLoot: () => scene.canPickUpLoot(entity),
        craftInto: (inputIdentifier, outputIdentifier, availableInput, wantedOutput) =>
            scene.craftInto(inputIdentifier, outputIdentifier, availableInput, wantedOutput),
        carriedItem: () => heldIdentifierOf(entity),
        itemCount: (identifier) =>
            entity.inventory.entries().reduce((count, [, container]) => count + countIn(container, identifier), 0),
        itemHasTag: (identifier, tag) => {
            const name = tag.startsWith('#') ? tag.slice(1) : tag;
            const namespaced = name.includes(':') ? name : `minecraft:${name}`;
            const type = scene.content().items.types.get(identifier);
            return type?.hasTag(name) === true || type?.hasTag(namespaced) === true;
        },
        itemHasComponent: (identifier, component) =>
            scene.content().items.types.get(identifier)?.hasComponent(component) === true,
        setCarriedItem: (identifier) => scene.setHeldItem(entity, identifier),
        inventory: () => carriedIdentifiersOf(entity),
        shareInventory: () => carriedIdentifiersOf(entity),
        giveItem: (mob, identifier, count) => scene.giveItem(entity, mob, identifier, count),
        giveCraftedItem: (mob, craft) => scene.giveCraftedItem(entity, mob, craft),
        dropItem: (identifier, position) =>
            scene.host.drop(blockPositionOf(position ?? entity.position), { identifier, count: 1 }),
        setBlock: (position, identifier, states = {}) =>
            scene.world.blocks.set(blockPositionOf(position), { identifier, states }, true),
        blockAt: (position) => scene.world.blocks.get(blockPositionOf(position)),
        javaBlockAt: (position) => {
            const at = blockPositionOf(position);
            const block = scene.world.blocks.get(at);
            if (block === undefined) return undefined;
            const java = bedrockBlockStateToJava(block.identifier, block.states);
            if (java.kind !== 'mapped') return undefined;
            // Bedrock names a cave vine without berries the same whether it is the tip or not, where
            // Java calls one with more vine under it `cave_vines_plant`.
            const below = scene.world.blocks.get({ x: at.x, y: at.y - 1, z: at.z })?.identifier;
            return java.java.name === 'minecraft:cave_vines' && below !== undefined && CAVE_VINES.has(below)
                ? {
                      name: 'minecraft:cave_vines_plant',
                      properties: { berries: java.java.properties.berries ?? 'false' }
                  }
                : java.java;
        },
        setJavaBlock: (position, state) => {
            const mapped = javaBlockStateToBedrock(state.name, state.properties);
            if (mapped.kind === 'unknown') return;
            scene.world.blocks.set(
                blockPositionOf(position),
                { identifier: mapped.bedrock.name, states: mapped.bedrock.states },
                true
            );
        },
        removeBlock: (position) => {
            const at = blockPositionOf(position);
            const { blocks } = scene.world;
            const block = blocks.get(at);
            const liquid = blocks.liquid?.(at);
            const left = block === undefined ? undefined : removedBlockOf(block, liquid);
            if (left === undefined) return false;
            if (liquid !== undefined) blocks.setLiquid?.(at, undefined);
            blocks.set(at, left, true);
            return true;
        },
        setDoorOpen: (position, open) =>
            setDoorOpen(scene.world.blocks, blockPositionOf(position), open, scene.world.effects),
        horizontalCollision: () => entity.horizontalCollision,
        breakDoor: (position) => {
            const at = blockPositionOf(position);
            const runtimeId = removeDoor(scene.world.blocks, at);
            if (runtimeId !== undefined) doorBreakEvents.crash(levelEvent, at, runtimeId);
        },
        doorBreakProgress: (position, stage) => doorBreakEvents.progress(levelEvent, blockPositionOf(position), stage),
        knockOnDoor: (position) => doorBreakEvents.knock(levelEvent, blockPositionOf(position)),
        breakBlock: (position) => scene.breakBlock(position),
        blockHasTag: (position, tag) => {
            const block = scene.world.blocks.get(blockPositionOf(position));
            return (
                block !== undefined &&
                javaBlockTagsForBedrock(scene.content().tags, block.identifier, block.states).includes(tag)
            );
        },
        spawn: (identifier, position, event, options) => {
            const spawned = scene.spawn(identifier, position, {
                ...(event === undefined ? {} : { event }),
                ...(options?.owned === true ? { ownerId: entity.id } : {}),
                ...(options?.yaw === undefined ? {} : { yaw: options.yaw }),
                ...(options?.data === undefined ? {} : { data: options.data })
            });
            if (spawned === undefined) return undefined;
            const fill = options?.fillEmptySlots;
            if (fill !== undefined) {
                const { inventory } = spawned.body;
                for (const slot of MOB_EQUIPMENT_SLOTS) {
                    const item = fill[slot];
                    if (item !== undefined && inventory.equipment(slot) === null)
                        inventory.setEquipment(slot, itemOfDrop({ identifier: item, count: 1 }, scene.content()));
                }
            }
            const enchant = options?.enchantFromProvider;
            if (enchant !== undefined) scene.enchantEquipmentFromProvider(spawned, enchant.provider, enchant.slots);
            if (options?.velocity !== undefined) spawned.body.velocity = options.velocity;
            if (options?.rides !== undefined) scene.mount(spawned.body, options.rides);
            return goalMobOf(spawned, scene);
        },
        self: () => scene.mobById(entity.id),
        fireOn: (mob, event) => {
            if (typeof mob.id === 'number') scene.byId(mob.id)?.instance.fire(event);
        },
        gameTime: () => scene.world.level.gameTime(),
        discard: (mob) => {
            if (typeof mob.id === 'number') scene.remove(mob.id, 'discarded');
        },
        moveSelf: (position, yaw, pitch, velocity) => {
            entity.position = position;
            entity.yaw = yaw;
            entity.pitch = pitch;
            if (velocity !== undefined) entity.velocity = velocity;
        },
        velocity: () => entity.velocity,
        surfaceY: (x, z) => {
            const { level } = scene.world;
            const view = scene.navigation();
            for (let y = level.maxY - 1; y >= level.minY; y -= 1) if (view.isSolid({ x, y, z })) return y + 1;
            return level.minY;
        },
        seaLevel: () => scene.world.level.seaLevel,
        fightOrigin: () => fightOriginOf(scene.byId(entity.id)?.spawnData),
        endCrystalsAlive: () => {
            if (scene.world.level.dimension !== END_DIMENSION) return undefined;
            const origin = fightOriginOf(scene.byId(entity.id)?.spawnData);
            let alive = 0;
            for (const other of scene.near(origin, CRYSTAL_RING_REACH))
                if (
                    other.identifier === END_CRYSTAL &&
                    Math.hypot(other.position.x - origin.x, other.position.z - origin.z) <= CRYSTAL_RING_REACH
                )
                    alive += 1;
            return alive;
        },
        playSound: (name) => scene.world.effects.playSound(blockPositionOf(entity.position), name),
        dropLoot: (table, position) => scene.dropLoot(table, position),
        openTrade: (player) => scene.openTrade(entity, player),
        tradingPlayer: () => (entity.tradingPlayer === undefined ? undefined : scene.mobById(entity.tradingPlayer)),
        setSitting: (sitting) => {
            entity.sitting = sitting;
        },
        setSleeping: (sleeping) => {
            entity.sleeping = sleeping;
        },
        isReadyToBreed: () => {
            const self = scene.byId(entity.id);
            return self !== undefined && isReadyToBreed(self);
        },
        canBreedWith: (mob) => scene.canBreedWith(entity, mob),
        breedWith: (mob) => scene.breedWith(entity, mob),
        canSee: (mob) => {
            if (distance(entity.position, mob.position()) > entity.facts.followRange) return false;

            const from = entityEyePosition(entity.position, entity.facts.box.height);
            const to = mob.lookPosition?.() ?? mob.position();
            const currentStep = scene.world.level.gameTime();
            if (currentStep !== sightStep) {
                sightByTarget.clear();
                sightStep = currentStep;
            }

            const blockRevision = scene.world.blocks.blockRevision?.();
            // Hosts without a world version cannot prove that a block on this ray stayed put.
            if (blockRevision === undefined) return scene.hasLineOfSight(from, to);

            const cached = sightByTarget.get(mob.id);
            if (
                cached !== undefined &&
                cached.blockRevision === blockRevision &&
                samePosition(cached.from, from) &&
                samePosition(cached.to, to)
            ) {
                return cached.visible;
            }

            const visible = scene.hasLineOfSight(from, to);
            // Copy endpoints: entity positions are live objects and can be replaced or moved.
            sightByTarget.set(mob.id, { from: { ...from }, to: { ...to }, blockRevision, visible });
            return visible;
        },
        hasLineOfSight: (mob) => {
            const to = mob.lookPosition?.() ?? mob.position();
            if (distance(entity.position, to) > LINE_OF_SIGHT_REACH) return false;
            return scene.hasLineOfSight(entityEyePosition(entity.position, entity.facts.box.height), to);
        },
        trigger: (event, target) => scene.trigger(entity, event, target),
        report: (message) => scene.report(`${entity.identifier}: ${message}`)
    };
};

/** One candidate of a neighbor search, with the key the search orders it by. */
interface Ranked {
    readonly mob: GoalMob;
    /** The squared distance from the searching entity, which {@link nearestFirst} sorts on. */
    readonly away: number;
}

/**
 * Puts every player within a radius of a position on the end of a search.
 *
 * Players are the host's rather than the runtime's, so both neighbor searches
 * have to merge them in, and both have to rank them the same way the mobs are
 * ranked for the one sort to be right.
 */
const appendPlayers = (found: Ranked[], here: EntityPosition, radius: number, scene: EntityScene): void => {
    const within = radius * radius;
    for (const player of scene.host.players()) {
        const away = squaredDistance(here, player.position);
        if (away <= within)
            found.push({
                mob: playerGoalMob(player, scene),
                away
            });
    }
};

/**
 * Orders a neighbor search nearest first.
 *
 * One sort over a key worked out once per candidate. The comparator used to
 * recompute the distance for both sides of every comparison, which is a
 * `Math.hypot` per comparison rather than one per candidate, and the mobs were
 * sorted a second time before the players were merged in, which a stable sort
 * over the same key makes no difference at all.
 */
const nearestFirst = (found: Ranked[]): readonly GoalMob[] => {
    found.sort((a, b) => a.away - b.away);
    return found.map((candidate) => candidate.mob);
};

/** Whether a mob is close enough for the entity's melee swing to land. */
export const withinMeleeReach = (from: EntityPosition, to: EntityPosition): boolean =>
    distance(from, to) <= MELEE_REACH;

/**
 * The families a player carries, which is what `is_family` compares a
 * targeting goal's `entity_types` entry against.
 *
 * Both names, because vanilla's entity files write both: a zombie's
 * `nearest_attackable_target` tests `player`, and the goals that spare
 * anything living test `mob`.
 */
const PLAYER_FAMILIES = ['player', 'mob'] as const;

/**
 * A player as a goal sees one.
 *
 * A player is not in the entity index and carries no component set. Use the
 * host's full filter view when it has one; otherwise answer identity, family,
 * and dynamic-tag facts and leave the rest unanswered.
 *
 * The position is read from the host on every call rather than taken from
 * `player`. A goal keeps the view it found for as long as it runs, as a tempt
 * goal keeps the player it started following, and the host's record is a copy
 * of where the player stood when the list was read. Java's goals hold the
 * `Player` itself, so they follow the player as it moves.
 *
 * @param player - The host's record of the player, whose position stands in once the player has left.
 * @param scene - The scene whose host answers where the player is now and what it holds.
 */
export const playerGoalMob = (player: ContentEntity, scene: EntityScene): GoalMob => {
    const { id, identifier } = player;
    const filterView = scene.host.playerView?.(id);
    const position = (): EntityPosition => playerById(scene, id)?.position ?? player.position;
    return {
        ...scene.combatOf(id),
        heldItem: () => scene.host.heldItemOf?.(id),
        id,
        position,
        lookPosition: () => {
            const at = position();
            return { x: at.x, y: at.y + EYE_HEIGHT, z: at.z };
        },
        view: (): FilterEntityView =>
            filterView ?? {
                id: () => id,
                names: (name) =>
                    name === 'is_family' ? PLAYER_FAMILIES : name === 'has_tag' ? (player.tags ?? []) : undefined
            },
        identifier: () => identifier,
        size: () => PLAYER_BOX
    };
};

/** One item stack lying in the world, as the pickup goals read it. */
export type { GoalItem };
