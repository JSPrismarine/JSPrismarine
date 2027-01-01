/**
 * What a level's behavior pack scripts read and write of its entities, blocks, items and
 * commands, over the server's own setters and command verbs, so a script's write is the write a
 * command makes ([ADR 0011](../../../../docs/adr/0011-a-world-exchanges-only-plain-data.md)).
 * Everything leaves as plain data: ids, positions, type ids and states.
 *
 * Entities are found in the level's built worlds by runtime id, which is the id scripts know them
 * by. A player's inventory is their session's, and any other entity's is the container its
 * `minecraft:inventory` declares, such as a chest minecart's.
 */
import { scriptHostVerbs } from './scriptHostVerbs';
import type { ScriptLevelAccess } from './LevelScriptWorld';
import type {
    ScriptBlockPermutation,
    ScriptCommandResult,
    ScriptCommandSource,
    ScriptEntityState,
    ScriptEquipmentSlot,
    ScriptItem,
    ScriptProperties
} from '@jsprismarine/script-host/host/world';
import type { ItemDynamicProperties } from '@jsprismarine/block-behaviors';
import { ATTRIBUTES } from '@jsprismarine/entities/attributes';
import type { AttributeName, AttributeSpec } from '@jsprismarine/entities/attributes';

import { getGametypeId, getGametypeName } from '@jsprismarine/minecraft';
import SpawnParticleEffectPacket from '@jsprismarine/protocol/bedrock/packet/SpawnParticleEffectPacket';
import { readMcStructure } from '@jsprismarine/structures/bedrockTemplate';
import { Vector3 } from '@jsprismarine/math';
import { NBTTagCompound } from '@jsprismarine/nbt';

import type { ContentItemDrop } from '../content/world/adapter';
import { ENTITY_EYE_HEIGHT_FRACTION } from '../entity/data/position';
import type { StoreActor } from '../entity/data/storeActors';
import { EYE_HEIGHT } from '../entity/playerEyes';
import type { MobEquipmentSlot } from '../entity/equipment';
import { mobEquipmentSlotOf } from '../entity/equipment';
import type { Item } from '../item/Item';
import { maxStackSizeOf } from '../item/Item';
import { itemFromContent } from '../item/itemFromContent';
import type Server from '../Server';
import type { Level } from '../world/Level';
import type { DynamicProperties, DynamicPropertyValue } from '../world/dynamicProperties';
import {
    DYNAMIC_PROPERTIES_TAG,
    dynamicPropertiesFromNbt,
    dynamicPropertiesToNbt,
    withPropertyWrites
} from '../world/dynamicProperties';
import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import { blockContainerAt } from '../command/host/containers';
import { dimensionIdOf, dimensionInLevel, javaDimensionIdOf } from '../command/host/support';
import { bedrockMobEffectId, normalizeStatusEffectId } from '../entity/StatusEffect';
import { damageSourceOfScript } from './scriptEntityEvents';
import { itemOfScriptItem, levelActors, presentActor } from './levelActors';
import { scriptScoreboard } from './scriptScoreboard';
import { scoreboardSends } from '../command/host/scoreboard';
import { levelCatalog, packBlockFacts } from './blocksItems/levelCatalog';
import { overworldSkyDarken } from '../world/skyDarken';
import { scriptEffectTypes } from '@jsprismarine/bedrock-data/script-catalog';

/** A slot's stack as a script reads it, or null for an empty one. */
export const scriptItemOf = (item: Item | null): ScriptItem | null => {
    if (item === null || item.getName() === 'minecraft:air' || item.getAmount() <= 0) return null;
    const nameTag = item.getCustomName();
    const lore = item.getLore();
    const most = item.getMaxDurability();
    const damage = most > 0 ? Math.max(0, most - item.getDurability()) : 0;
    const canDestroy = item.getCanDestroyBlocks();
    const canPlaceOn = item.getCanPlaceOnBlocks();
    return {
        typeId: item.getName(),
        amount: item.getAmount(),
        ...(nameTag === undefined ? {} : { nameTag }),
        ...(lore.length === 0 ? {} : { lore }),
        ...(damage > 0 ? { damage } : {}),
        ...(canDestroy.length === 0 ? {} : { canDestroy }),
        ...(canPlaceOn.length === 0 ? {} : { canPlaceOn })
    };
};

/** A stack's dynamic properties as a script reads them, by pack and then by id. */
const scriptPropertiesOf = (properties: ItemDynamicProperties): ReadonlyMap<string, ScriptProperties> =>
    new Map(Object.entries(properties).map(([pack, values]) => [pack, new Map(Object.entries(values))]));

/** A script's dynamic properties of a stack as a drop keeps them, leaving out a pack with none. */
const dropPropertiesOf = (properties: ReadonlyMap<string, ScriptProperties>): ItemDynamicProperties =>
    Object.fromEntries(
        [...properties]
            .filter(([, values]) => values.size > 0)
            .map(([pack, values]) => [pack, Object.fromEntries(values)])
    );

/** A container slot's stack as a script reads it, or null for an empty one. */
const scriptItemOfDrop = (drop: ContentItemDrop | undefined): ScriptItem | null => {
    if (drop === undefined || drop.identifier === 'minecraft:air' || drop.count <= 0) return null;
    return {
        typeId: drop.identifier,
        amount: drop.count,
        ...(drop.customName === undefined ? {} : { nameTag: drop.customName }),
        ...(drop.lore === undefined || drop.lore.length === 0 ? {} : { lore: drop.lore }),
        ...(drop.damage === undefined || drop.damage <= 0 ? {} : { damage: drop.damage }),
        ...(drop.canDestroy === undefined || drop.canDestroy.length === 0 ? {} : { canDestroy: drop.canDestroy }),
        ...(drop.canPlaceOn === undefined || drop.canPlaceOn.length === 0 ? {} : { canPlaceOn: drop.canPlaceOn }),
        ...(drop.keepOnDeath === true ? { keepOnDeath: true } : {}),
        ...(drop.lockMode === undefined ? {} : { lockMode: drop.lockMode }),
        ...(drop.dynamicProperties === undefined
            ? {}
            : { dynamicProperties: scriptPropertiesOf(drop.dynamicProperties) })
    };
};

/**
 * A script's stack as a container slot holds it. A stack the slot already held keeps what a
 * script cannot see of it, such as its enchantments, when only what a script sees changed.
 */
const dropOfScriptItem = (item: ScriptItem, held: ContentItemDrop | undefined): ContentItemDrop => {
    const {
        customName: _name,
        lore: _lore,
        damage: _damage,
        canDestroy: _canDestroy,
        canPlaceOn: _canPlaceOn,
        keepOnDeath: _keepOnDeath,
        lockMode: _lockMode,
        dynamicProperties: _dynamicProperties,
        ...kept
    } = held?.identifier === item.typeId ? held : { identifier: '' };
    const properties = dropPropertiesOf(item.dynamicProperties ?? new Map());
    return {
        ...kept,
        identifier: item.typeId,
        count: item.amount,
        ...(item.nameTag === undefined ? {} : { customName: item.nameTag }),
        ...(item.lore === undefined || item.lore.length === 0 ? {} : { lore: item.lore }),
        ...(item.damage === undefined || item.damage <= 0 ? {} : { damage: item.damage }),
        ...(item.canDestroy === undefined || item.canDestroy.length === 0 ? {} : { canDestroy: item.canDestroy }),
        ...(item.canPlaceOn === undefined || item.canPlaceOn.length === 0 ? {} : { canPlaceOn: item.canPlaceOn }),
        ...(item.keepOnDeath === true ? { keepOnDeath: true } : {}),
        ...(item.lockMode === undefined ? {} : { lockMode: item.lockMode }),
        ...(Object.keys(properties).length === 0 ? {} : { dynamicProperties: properties })
    };
};

/** Each equipment slot a script names, with the server's name for it, in the order a script reads them. */
const EQUIPMENT_SLOTS = [
    ['Mainhand', 'mainhand'],
    ['Offhand', 'offhand'],
    ['Head', 'head'],
    ['Chest', 'chest'],
    ['Legs', 'legs'],
    ['Feet', 'feet'],
    ['Body', 'body']
] as const satisfies readonly (readonly [ScriptEquipmentSlot, MobEquipmentSlot])[];

/**
 * A player's hunger, saturation and exhaustion, which BDS gives the attribute components
 * `minecraft:player.hunger`, `player.saturation` and `player.exhaustion`: the field each is kept
 * in and its default, as the `entity-attributes` scenario recorded.
 */
const PLAYER_VITALS: Readonly<
    Record<
        string,
        { readonly field: 'vitals.food' | 'vitals.saturation' | 'vitals.exhaustion'; readonly default: number }
    >
> = {
    'minecraft:player.hunger': { field: 'vitals.food', default: 20 },
    'minecraft:player.saturation': { field: 'vitals.saturation', default: 5 },
    'minecraft:player.exhaustion': { field: 'vitals.exhaustion', default: 0 }
};

/** The largest a player's hunger, saturation or exhaustion reads. */
const VITAL_MAX = 20;

/** The largest 32-bit float, which bounds an attribute BDS gives no maximum. */
const FLOAT_MAX = 3.4028234663852886e38;

/**
 * The attributes BDS gives every mob whatever its definition says, with the values it gives one
 * whose definition declares none, as the `entity-values` and `entity-attributes` scenarios
 * recorded: an NPC declares no health and reads 20 with no upper bound, and an armor stand
 * declares no movement and reads 0.7.
 */
const MOB_ATTRIBUTE_DEFAULTS: ReadonlyMap<AttributeName, AttributeSpec> = new Map<AttributeName, AttributeSpec>([
    ['health', { base: 20, max: FLOAT_MAX }],
    ['movement', { base: 0.7 }],
    ['underwater_movement', { base: 0.02 }],
    ['lava_movement', { base: 0.02 }]
]);

/** A player's game mode as the Script API names it, or undefined for one it has no name for. */
export const gameModeName = (gamemode: number) => {
    try {
        return getGametypeName(gamemode);
    } catch {
        return undefined;
    }
};

/**
 * Builds the access of one level's scripts.
 * @param server - The server whose content, sessions and commands the scripts reach.
 * @param level - The level the scripts run in.
 */
export const levelScriptAccess = (server: Server, level: Level): ScriptLevelAccess => {
    const present = presentActor;
    const { worldOf, actorOf, sessionOf } = levelActors(server, level);
    const stateOf = (actor: StoreActor): ScriptEntityState => {
        const id = String(actor.getRuntimeId());
        const session = actor.getType() === 'minecraft:player' ? sessionOf(id) : undefined;
        const position = actor.getPosition();
        const name = session?.identity.name;
        const feet = actor.getFeetY();
        const eyes = session === undefined ? actor.getBox().height * ENTITY_EYE_HEIGHT_FRACTION : EYE_HEIGHT;
        const player = session?.getPlayer();
        const gameMode = player === undefined ? undefined : gameModeName(player.gamemode);
        const capacity = actor.entity.body.containerCapacity;
        return {
            id,
            typeId: actor.getType(),
            dimension: actor.getWorld().getDimension().bedrockName,
            location: { x: position.getX(), y: actor.getFeetY(), z: position.getZ() },
            // A player's name tag is their name, as on BDS.
            nameTag: actor.getName() === '' && name !== undefined ? name : actor.getName(),
            tags: actor.getTags(),
            ...(name === undefined ? {} : { name }),
            ...(player === undefined
                ? capacity > 0
                    ? { inventorySize: capacity }
                    : {}
                : {
                      inventorySize: player.getInventory().container('inventory').size,
                      selectedSlot: player.getInventory().getHandSlot(),
                      sneaking: player.isSneaking()
                  }),
            ...(gameMode === undefined ? {} : { gameMode }),
            rotation: { x: actor.pitch, y: actor.yaw },
            // BDS keeps a head's height as a 32-bit float.
            headLocation: { x: position.getX(), y: Math.fround(feet + eyes), z: position.getZ() }
        };
    };
    /** The runtime id of the entity in the level whose saved id, its `UniqueID`, is `saved`. */
    const liveActor = (saved: bigint): string | undefined => {
        for (const world of level.worlds()) {
            for (const actor of world.getActors()) {
                const nbt = present(actor) ? actor.persistentNbt : null;
                if (nbt?.has('UniqueID') === true && nbt.getLong('UniqueID', 0n) === saved) {
                    return String(actor.getRuntimeId());
                }
            }
        }
        return undefined;
    };
    /**
     * What holds an entity's actor record tags, which its dynamic properties live in: its actor
     * while it is in a store, and for a player in none, such as one who has joined but whose chunk
     * is not ready yet, the store player, which carries the tags into the store.
     */
    const tagHolderOf = (id: string): ActorTagHolder | undefined =>
        (actorOf(id) ?? sessionOf(id)?.getPlayer()) as ActorTagHolder | undefined;
    const verb = scriptHostVerbs(server, level);
    const refOf = (actor: StoreActor) => ({
        id: String(actor.getRuntimeId()),
        type: actor.getType(),
        name: actor.getName(),
        isPlayer: actor.getType() === 'minecraft:player',
        position: { x: actor.getPosition().getX(), y: actor.getFeetY(), z: actor.getPosition().getZ() },
        rotation: { yaw: actor.yaw, pitch: actor.pitch },
        dimension: actor.getWorld().getDimension().id
    });
    const javaDimension = (dimension: string): string => worldOf(dimension)?.getDimension().id ?? dimension;
    /**
     * The dimension a command the script runs carries, with this level's name after it when the
     * level is not the entry level, as a player's command there carries it: a selector limited to
     * the source's world compares it with each entity's.
     */
    const commandDimension = (dimension: string): string => {
        const world = worldOf(dimension);
        return world === undefined
            ? dimensionInLevel(server, javaDimensionIdOf(dimension), level)
            : dimensionIdOf(world);
    };
    const stackOf = (item: ScriptItem) => itemOfScriptItem(server, item);
    /**
     * An entity's attribute. A mob whose definition leaves out one of the attributes BDS gives
     * every mob has BDS's default for it, see {@link MOB_ATTRIBUTE_DEFAULTS}, declared on it the
     * first time a script reads it.
     */
    const attributeOf = (actor: StoreActor | undefined, name: AttributeName) => {
        const attributes = actor?.entity.instance.attributes;
        const found = attributes?.get(name);
        const fallback = MOB_ATTRIBUTE_DEFAULTS.get(name);
        if (found !== undefined || attributes === undefined || fallback === undefined) return found;
        const mob = attributes.get('health') !== undefined || attributes.get('movement') !== undefined;
        return mob ? attributes.define(name, fallback) : undefined;
    };
    /** The attribute a component id names, such as `health` for `minecraft:health`. */
    const attributeName = (component: string): AttributeName | undefined =>
        ATTRIBUTES.find((name) => `minecraft:${name}` === component);

    return {
        entity: (id) => {
            const actor = actorOf(id);
            return actor === undefined ? undefined : stateOf(actor);
        },
        entities: (dimension) => (worldOf(dimension)?.getActors() ?? []).filter(present).map(stateOf),
        spawnEntity: (dimension, typeId, location) => {
            if (!server.getContent().entities.registry.has(typeId)) return 'unknown-type';
            const world = worldOf(dimension);
            const loaded = world?.getLoadedChunk(Math.floor(location.x) >> 4, Math.floor(location.z) >> 4) ?? null;
            if (loaded === null) return 'unloaded';
            const spawned = verb((host) =>
                host.entities.summon(typeId, location, { yaw: 0, pitch: 0 }, { dimension: javaDimension(dimension) })
            );
            return spawned?.id ?? 'unknown-type';
        },
        teleport: (id, dimension, location, rotation) => {
            const actor = actorOf(id);
            if (actor !== undefined) {
                verb((host) =>
                    host.entities.teleport(
                        refOf(actor),
                        location,
                        rotation === undefined
                            ? { yaw: actor.yaw, pitch: actor.pitch }
                            : { yaw: rotation.y, pitch: rotation.x },
                        javaDimension(dimension)
                    )
                );
            }
        },
        kill: (id) => {
            const actor = actorOf(id);
            return actor !== undefined && verb((host) => host.entities.kill(refOf(actor)));
        },
        remove: (id) => {
            const actor = actorOf(id);
            actor?.getWorld().dataEntities().runtime.remove(actor.entity.id, 'body removed');
        },
        setNameTag: (id, nameTag) => actorOf(id)?.setName(nameTag),
        addTag: (id, tag) => actorOf(id)?.addTag(tag) ?? false,
        removeTag: (id, tag) => actorOf(id)?.removeTag(tag) ?? false,
        inventory: (id) => {
            const actor = actorOf(id);
            if (actor === undefined) return undefined;
            const inventory =
                sessionOf(id)?.getPlayer().getInventory().container('inventory') ??
                actor.entity.body.inventory.container('inventory');
            // A mob with no `minecraft:inventory` has no container a script reaches, as on BDS.
            return inventory.size === 0 ? undefined : inventory.items().map(scriptItemOf);
        },
        setInventoryItem: (id, slot, item) => {
            const session = sessionOf(id);
            const inventory =
                session?.getPlayer().getInventory().container('inventory') ??
                actorOf(id)?.entity.body.inventory.container('inventory');
            if (inventory === undefined) return;
            if (item === undefined) inventory.set(slot, null);
            else {
                const stack = stackOf(item);
                if (stack === undefined) return;
                inventory.set(slot, stack);
            }
            if (session !== undefined) session.released(session.sendInventory());
        },
        heightRange: (dimension) => {
            // A dimension nobody has entered has no world yet, so its range is its type's.
            const type =
                worldOf(dimension)?.getDimension() ??
                [...level.getStems().keys()]
                    .map((stem) => level.dimensionTypeOf(stem))
                    .find((each) => each.bedrockName === dimension);
            return type === undefined ? { min: -64, max: 320 } : { min: type.minY, max: type.minY + type.height };
        },
        block: (dimension, location) => {
            const world = worldOf(dimension);
            if (world === undefined) return undefined;
            const { x, y, z } = location;
            if (world.getLoadedChunk(x >> 4, z >> 4) === null) return undefined;
            const type = world.getDimension();
            // The height just above the top holds air on BDS.
            if (y >= type.minY + type.height) return { typeId: 'minecraft:air', states: {} };
            const found = world.loadedBlockAt(x, y, z);
            return found === undefined ? undefined : { typeId: found.name, states: { ...found.states } };
        },
        setBlock: (dimension, location, permutation) => {
            worldOf(dimension)?.setLoadedBlockState(
                location.x,
                location.y,
                location.z,
                { name: permutation.typeId, states: permutation.states },
                true
            );
        },
        resolveBlock: (typeId, states) => resolveBlock(server, typeId, states),
        catalog: levelCatalog({
            blockTypes: () => server.getContent().blocks.types.keys(),
            itemTypes: () => server.getContent().items.types.keys(),
            blockFacts: (typeId) => packBlockFacts(server.getContent(), typeId)
        }),
        blockLight: (dimension, { x, y, z }) => {
            const world = worldOf(dimension);
            if (world === undefined || world.getLoadedChunk(x >> 4, z >> 4) === null) return undefined;
            const systems = world.getSystems();
            const sky = systems.getSkyLight?.(x, y, z) ?? systems.lighting.getSkyLight(x, y, z);
            return {
                block: systems.getBlockLight?.(x, y, z) ?? systems.lighting.getBlockLight(x, y, z),
                // As BDS reads it, the sky light falls with the time and the weather: 15 at noon
                // and 4 at midnight under the open sky. The light engine keeps the daytime value.
                sky: Math.max(0, sky - overworldSkyDarken(world.getDayTime(), world.getWeather()))
            };
        },
        waterlogged: (dimension, { x, y, z }) => {
            const world = worldOf(dimension);
            if (world === undefined || world.getLoadedChunk(x >> 4, z >> 4) === null) return undefined;
            return world.loadedLiquidAt(x, y, z) !== undefined;
        },
        setWaterlogged: (dimension, { x, y, z }, waterlogged) => {
            // A still water source, as BDS puts into the liquid layer; air takes it out.
            const runtimeId = waterlogged
                ? BlockRuntimeIds.tryGetByState('minecraft:water', { liquid_depth: 0 })
                : BlockRuntimeIds.getByName('minecraft:air');
            if (runtimeId !== null) worldOf(dimension)?.setLoadedLiquidRuntimeId(x, y, z, runtimeId);
        },
        itemType: (typeId) => {
            const content = server.getContent();
            if (!content.items.types.has(typeId)) return undefined;
            const maxDurability = itemFromContent(typeId, content)?.getMaxDurability() ?? 0;
            return {
                typeId,
                maxStackSize: maxStackSizeOf(typeId, content),
                ...(maxDurability > 0 ? { maxDurability } : {})
            };
        },
        equipment: (id) => {
            // Only a player has equipment a script reaches, as on BDS.
            const inventory = sessionOf(id)?.getPlayer().getInventory();
            if (inventory === undefined) return undefined;
            const slots: Partial<Record<ScriptEquipmentSlot, ScriptItem>> = {};
            for (const [slot, equipped] of EQUIPMENT_SLOTS) {
                const item = scriptItemOf(inventory.equipment(equipped));
                if (item !== null) slots[slot] = item;
            }
            return { slots, armor: inventory.getArmorDefensePoints(), toughness: inventory.getArmorToughness() };
        },
        setEquipment: (id, slot, item) => {
            const session = sessionOf(id);
            const inventory = session?.getPlayer().getInventory();
            if (session === undefined || inventory === undefined || slot === 'Body') return false;
            const stack = item === undefined ? undefined : stackOf(item);
            if (item !== undefined && stack === undefined) return false;
            const equipped = EQUIPMENT_SLOTS.find(([named]) => named === slot)?.[1];
            if (equipped === undefined) return false;
            // An armor slot takes only a piece worn there, as the item's `minecraft:wearable` says.
            if (equipped !== 'mainhand' && equipped !== 'offhand' && stack !== undefined) {
                const worn = stack.getEquipmentSlot();
                if (worn === undefined || mobEquipmentSlotOf(worn) !== equipped) return false;
            }
            if (!inventory.setEquipment(equipped, stack ?? null)) return false;
            session.released(session.sendInventory());
            return true;
        },
        attribute: (id, component) => {
            const vital = PLAYER_VITALS[component];
            if (vital !== undefined) {
                const components = sessionOf(id)?.getPlayer().getComponents();
                if (components === undefined) return undefined;
                return {
                    current: Math.fround(components.get(vital.field)),
                    default: vital.default,
                    min: 0,
                    max: VITAL_MAX
                };
            }
            const name = attributeName(component);
            const found = name === undefined ? undefined : attributeOf(actorOf(id), name);
            if (found === undefined) return undefined;
            // BDS keeps attributes as 32-bit floats, and bounds a speed only by the largest of them.
            return {
                current: Math.fround(found.current),
                default: Math.fround(found.base),
                min: Math.fround(found.min),
                max: name === 'health' ? Math.fround(found.max) : FLOAT_MAX
            };
        },
        setAttribute: (id, component, value) => {
            const vital = PLAYER_VITALS[component];
            if (vital !== undefined) {
                sessionOf(id)?.getPlayer().getComponents().set(vital.field, value);
                return;
            }
            const name = attributeName(component);
            const attributes = actorOf(id)?.entity.instance.attributes;
            const found = name === undefined ? undefined : attributeOf(actorOf(id), name);
            if (name === undefined || attributes === undefined || found === undefined) return;
            if (value > found.max) attributes.setMax(name, value);
            attributes.set(name, value);
        },
        dimensionTypes: () =>
            [...level.getDimensionTypes().values()]
                .sort((a, b) => a.bedrockId - b.bedrockId)
                .map((type) => type.bedrockName),
        // BDS lists `minecraft:empty`, the effect with id 0, among its types, as the
        // `entity-components` scenario recorded.
        // The types the pinned BDS lists, minecraft:freezing among them, which has no network id here.
        effectTypes: () => scriptEffectTypes,
        setSneaking: (id, sneaking) => {
            const session = sessionOf(id);
            if (session === undefined) return;
            session.inputs().setPlayerSneaking(session.getPlayer(), sneaking);
        },
        showTitle: (id, title) => {
            const actor = actorOf(id);
            if (actor !== undefined) verb((host) => host.server.sendTitle([refOf(actor)], title));
        },
        playSound: ({ sound, dimension, location, volume, pitch, player }) => {
            const listener = player === undefined ? undefined : actorOf(player);
            const listeners =
                player === undefined
                    ? (worldOf(dimension)?.getActors() ?? []).filter((actor) => actor.getType() === 'minecraft:player')
                    : listener === undefined
                      ? []
                      : [listener];
            verb((host) => host.world.playSound(sound, listeners.map(refOf), location, volume, pitch));
        },
        spawnParticle: (dimension, effect, location, molangVariables, player) => {
            if (player === undefined) {
                verb((host) => host.world.particle(effect, location, javaDimension(dimension), molangVariables));
                return;
            }
            const session = sessionOf(player);
            const world = worldOf(dimension);
            if (session === undefined || world === undefined) return;
            const packet = new SpawnParticleEffectPacket();
            packet.dimensionId = world.getDimension().bedrockId;
            packet.effectName = effect;
            packet.position = new Vector3(location.x, location.y, location.z);
            if (molangVariables !== undefined) packet.molangVariables = molangVariables;
            session.released(session.send(packet));
        },
        isEffectType: (typeId) => bedrockMobEffectId(normalizeStatusEffectId(typeId)) !== undefined,
        effects: (id) =>
            actorOf(id)
                ?.getStatusEffects()
                .map(({ id: typeId, amplifier, durationTicks }) => ({ typeId, amplifier, duration: durationTicks })),
        addEffect: (id, { typeId, amplifier, duration, showParticles }) => {
            actorOf(id)?.addStatusEffect({
                id: typeId,
                amplifier,
                durationTicks: duration,
                showParticles,
                showIcon: showParticles
            });
        },
        removeEffect: (id, typeId) => actorOf(id)?.removeStatusEffect(typeId) ?? false,
        blockInventory: (dimension, location) => {
            const world = worldOf(dimension);
            const container =
                world === undefined
                    ? undefined
                    : blockContainerAt(server, world, new Vector3(location.x, location.y, location.z));
            return container === undefined
                ? undefined
                : Array.from({ length: container.size }, (_, slot) => scriptItemOfDrop(container.get(slot)));
        },
        setBlockInventoryItem: (dimension, location, slot, item) => {
            const world = worldOf(dimension);
            const container =
                world === undefined
                    ? undefined
                    : blockContainerAt(server, world, new Vector3(location.x, location.y, location.z));
            if (container === undefined) return;
            container.set(slot, item === undefined ? undefined : dropOfScriptItem(item, container.get(slot)));
            container.commit();
        },
        placeStructure: (dimension, location, structure) => {
            const world = worldOf(dimension);
            if (world === undefined) return;
            let template: ReturnType<typeof readMcStructure>;
            try {
                template = readMcStructure(structure);
            } catch (error: unknown) {
                server.getLogger().warn(`A GameTest structure could not be read: ${String(error)}`);
                return;
            }
            for (const { pos, state } of template.blocks) {
                const block = template.palette[state];
                if (block === undefined) continue;
                const [x, y, z] = [location.x + pos[0], location.y + pos[1], location.z + pos[2]];
                if (world.getLoadedChunk(x >> 4, z >> 4) === null) continue;
                world.setLoadedBlockState(x, y, z, { name: block.name, states: block.states }, true);
            }
        },
        setGameMode: (id, gameMode) => {
            const session = sessionOf(id);
            if (session !== undefined) session.released(session.setGamemode(getGametypeId(gameMode.toLowerCase())));
        },
        setSelectedSlot: (id, slot) => {
            const session = sessionOf(id);
            if (session === undefined) return;
            session.getPlayer().getInventory().setHandSlot(slot);
            session.released(session.presenter.showHeldSlot(slot));
        },
        applyDamage: (id, amount, source) => {
            const actor = actorOf(id);
            if (actor === undefined || !actor.isAlive() || !(amount > 0)) return false;
            const blow = damageSourceOfScript(source, actorOf);
            // A blow inside the grace period of a stronger one lands without taking health, and
            // BDS still reports it as applied, as the `entity-events` scenario recorded.
            return actor.getWorld().dataEntities().damageEntity(actor, amount, blow, 'command') !== undefined;
        },
        dynamicProperties: (owner, pack) => {
            if (owner === 'world') return level.getDynamicProperties().of(pack);
            const holder = tagHolderOf(owner.entity);
            return holder === undefined ? undefined : (actorProperties(holder).get(pack) ?? new Map());
        },
        setDynamicProperties: (owner, pack, values) => {
            if (owner === 'world') level.getDynamicProperties().write(pack, values);
            else {
                const holder = tagHolderOf(owner.entity);
                if (holder !== undefined) writeActorProperties(holder, pack, values);
            }
        },
        clearDynamicProperties: (owner, pack) => {
            if (owner === 'world') level.getDynamicProperties().clear(pack);
            else {
                const holder = tagHolderOf(owner.entity);
                const ids = holder === undefined ? [] : [...(actorProperties(holder).get(pack)?.keys() ?? [])];
                if (holder !== undefined && ids.length > 0) {
                    writeActorProperties(holder, pack, new Map(ids.map((id) => [id, undefined])));
                }
            }
        },
        scoreboard: scriptScoreboard(
            level.getScoreboard(),
            (id) => {
                const actor = actorOf(id);
                if (actor === undefined) return undefined;
                const name = actor.getType() === 'minecraft:player' ? sessionOf(id)?.identity.name : undefined;
                const nbt = actor.persistentNbt;
                return {
                    type: name === undefined ? 'Entity' : 'Player',
                    name: name ?? id,
                    ...(nbt?.has('UniqueID') === true ? { saved: nbt.getLong('UniqueID', 0n) } : {})
                };
            },
            liveActor,
            // The level's players see a script's changes as they see a command's.
            scoreboardSends(
                server,
                () => level.getScoreboard(),
                () => level,
                (session, sent) => session.released(sent)
            )
        ),
        runCommand: (command: string, source: ScriptCommandSource): ScriptCommandResult => {
            const manager = server.getCommandManager();
            if ('dimension' in source)
                return manager.runScriptCommand(
                    command,
                    { dimension: commandDimension(source.dimension) },
                    source.minEngineVersion
                );
            const actor = actorOf(source.entity);
            if (actor === undefined) return { error: 'The entity is gone' };
            return manager.runScriptCommand(command, { entity: actor }, source.minEngineVersion);
        },
        // The selector is read as a command of the player's would read it, or the server's in the
        // Overworld, so `@a[tag=vip]` matches what `/tellraw @a[tag=vip]` would.
        selectEntities: (selector: string, player: string | undefined): readonly string[] | undefined => {
            const manager = server.getCommandManager();
            const actor = player === undefined ? undefined : actorOf(player);
            const source =
                actor === undefined ? { dimension: commandDimension('minecraft:overworld') } : { entity: actor };
            return manager.selectForScript(selector, source)?.map((entity) => entity.id);
        }
    };
};

/** What keeps an entity's actor record tags: a store actor, or a store player while it is in no store. */
type ActorTagHolder = Pick<StoreActor, 'persistentNbt'>;

/**
 * An entity's dynamic properties, which it keeps in its actor record's `DynamicProperties` tag
 * as BDS does. The record's tags this server does not model are a logged field of the entity, so
 * a write reaches the change log and the next save.
 */
const actorProperties = (actor: ActorTagHolder): DynamicProperties => {
    const tag = actor.persistentNbt?.getCompound(DYNAMIC_PROPERTIES_TAG, false);
    return tag === null || tag === undefined ? new Map() : dynamicPropertiesFromNbt(tag);
};

/** Writes some of one pack's dynamic properties of an entity into its actor record. */
const writeActorProperties = (
    actor: ActorTagHolder,
    pack: string,
    values: ReadonlyMap<string, DynamicPropertyValue | undefined>
): void => {
    const nbt = actor.persistentNbt ?? new NBTTagCompound('');
    const all = new Map(actorProperties(actor));
    const next = withPropertyWrites(all.get(pack), values);
    if (next === undefined) all.delete(pack);
    else all.set(pack, next);
    if (all.size === 0) nbt.remove(DYNAMIC_PROPERTIES_TAG);
    else nbt.addChild(dynamicPropertiesToNbt(all, DYNAMIC_PROPERTIES_TAG));
    actor.persistentNbt = nbt;
};

/**
 * Completes a permutation: a state the script left out takes its default, and a value the state
 * does not allow takes the default too, as on BDS.
 * @returns Undefined for a type the content lacks or a state the type does not have.
 */
const resolveBlock = (
    server: Server,
    typeId: string,
    states: Readonly<Record<string, string | number | boolean>>
): ScriptBlockPermutation | undefined => {
    const type = server.getContent().blocks.types.get(typeId);
    if (type === undefined) return undefined;
    const defaults = type.state().values;
    const allowed: Record<string, string | number | boolean> = {};
    for (const [name, value] of Object.entries(states)) {
        if (!(name in defaults)) return undefined;
        try {
            type.state({ ...allowed, [name]: value });
            allowed[name] = value;
        } catch {
            // A value the state does not allow keeps the default.
        }
    }
    return { typeId, states: { ...type.state(allowed).values } };
};
