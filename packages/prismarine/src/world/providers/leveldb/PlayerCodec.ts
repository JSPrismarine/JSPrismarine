/**
 * A player data record against the NBT a Bedrock world stores it as.
 *
 * Same rule as `blockentity/contentRecord.ts`: a field Bedrock has a schema for is written
 * under Bedrock's own tag, so a vanilla tool and the game itself read the record, and a field
 * it has no schema for goes under a namespaced tag of this project's own. `Inventory`, `Armor`,
 * `Offhand`, `EnderChestInventory`, `SelectedInventorySlot`, `PlayerGameType`, `Pos`,
 * `Rotation`, `PortalCooldown`, `DimensionId`, `SpawnDimension` and the `Attributes` list are
 * all Bedrock's. The advancement progress and the enchantment seed are not, so they live under
 * {@link SAVED_TAG}.
 *
 * A dimension is written twice: Bedrock's integer, which is what the game reads, and the Java id
 * under {@link SAVED_TAG}, which wins on the way back. The vanilla three have fixed integers; a
 * custom type's integer is whatever its `Level` handed it, so a caller that has the level's
 * dimension types passes them in and the codec answers from those before the vanilla table.
 *
 * Item stacks go through `inventory/itemNbt.ts`, which is the one place that states Bedrock's
 * item compound; a container block entity writes its stacks through the same module.
 *
 * Every root tag the codec does not write is the player's own, as `EntitySerializer` treats an
 * actor's: a script's `DynamicProperties`, or what the game wrote into a record it made. They
 * travel as the record's `persistentNbt` and are written back at the root untouched.
 */
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { getGametypeId, getGametypeName } from '@jsprismarine/minecraft';

import { itemSlotsFromNbt, itemSlotsToNbt } from '../../../inventory/itemNbt';
import { nbtBase64Of, nbtOfBase64 } from '../../../nbtBytes';
import type { StoredInventory, StoredItemStack } from '../../../inventory/persistence';
import type { StoredPlayerAttribute, WorldPlayerData } from '../../World';
import type { StoredSpawnPoint } from '../../RespawnPoint';
import { storedRecipeBookSettings } from '../../../crafting/recipeBook';
import type { RecipeBookSettings } from '../../../player/presenter/SessionPresenter';
import { isRecord } from '../../../utils/isRecord';
import { dimensionByBedrockId, dimensionByName } from '../../DimensionType';
import type { DimensionType } from '../../DimensionType';

/**
 * The dimension types the codec resolves an id or a name against before the vanilla table:
 * a level's `getDimensionTypes().values()`, or nothing for a codec without a level behind it.
 * Read once per record, so a one-shot iterator is fine.
 */
export type KnownDimensions = Iterable<DimensionType>;

/**
 * The Bedrock integer a dimension name stands for.
 *
 * A stored name is spelled as `DimensionType.name` spells it, the Bedrock name for the vanilla
 * three and the Java id for a custom type, so the level's types answer by either spelling
 * first and the vanilla table after that.
 */
const bedrockIdOf = (name: string, known: readonly DimensionType[]): number | undefined => {
    for (const type of known) if (type.name === name || type.id === name) return type.bedrockId;
    return dimensionByName(name)?.bedrockId;
};

/** The Java id a Bedrock integer stands for, through the level's types first. */
const javaIdOf = (bedrockId: number, known: readonly DimensionType[]): string | undefined => {
    for (const type of known) if (type.bedrockId === bedrockId) return type.id;
    return dimensionByBedrockId(bedrockId)?.id;
};

/** The compound holding every field Bedrock has no schema for. */
const SAVED_TAG = 'JSPrismarine';

/** The containers a player carries, by the tag Bedrock files each under. */
const CONTAINER_TAGS = {
    items: 'Inventory',
    armor: 'Armor',
    offhand: 'Offhand',
    enderChest: 'EnderChestInventory'
} as const satisfies Record<Exclude<keyof StoredInventory, 'handSlot'>, string>;

/** How many slots each container has, so a read lands a slot index in the right place. */
const CONTAINER_SIZES = { items: 36, armor: 4, offhand: 1, enderChest: 27 } as const;

/** The attributes the record carries, by the identifier Bedrock files each under. */
const ATTRIBUTE_NAMES = {
    health: 'minecraft:health',
    food: 'minecraft:player.hunger',
    saturation: 'minecraft:player.saturation',
    level: 'minecraft:player.level',
    progress: 'minecraft:player.experience'
} as const;

/** The bounds Bedrock writes beside each attribute value. */
const ATTRIBUTE_BOUNDS: Record<keyof typeof ATTRIBUTE_NAMES, { min: number; max: number }> = {
    health: { min: 0, max: 20 },
    food: { min: 0, max: 20 },
    saturation: { min: 0, max: 20 },
    level: { min: 0, max: 24791 },
    progress: { min: 0, max: 1 }
};

/** Attribute names represented by the older explicit fields on {@link WorldPlayerData}. */
const LEGACY_ATTRIBUTE_NAMES = new Set<string>(Object.values(ATTRIBUTE_NAMES));

const floatList = (values: readonly number[]): Set<Types.FloatVal> =>
    new Set(values.map((value) => new Types.FloatVal(value)));

const numbersIn = (nbt: NBTTagCompound, name: string): number[] => {
    const values = nbt.getList(name, false);
    return values ? Array.from(values, (value) => Number(value?.getValue?.() ?? value ?? 0)) : [];
};

const compoundsIn = (nbt: NBTTagCompound, name: string): NBTTagCompound[] => {
    const values = nbt.getList(name, false);
    if (values === null) return [];

    const compounds: NBTTagCompound[] = [];
    for (const value of values) if (value instanceof NBTTagCompound) compounds.push(value);
    return compounds;
};

/** A gamemode name for whatever number the record holds, rather than a throw for an odd one. */
const gamemodeName = (value: number): string => {
    try {
        return getGametypeName(value);
    } catch {
        return 'Survival';
    }
};

/** One container back as a dense slot array, since vanilla writes only the filled slots. */
const containerFromNbt = (nbt: NBTTagCompound, tag: string, size: number): (StoredItemStack | null)[] => {
    const slots = new Array<StoredItemStack | null>(size).fill(null);

    for (const { slot, stack } of itemSlotsFromNbt(nbt, tag)) {
        if (slot >= 0 && slot < slots.length) slots[slot] = stack;
    }

    return slots;
};

/** One attribute in Bedrock's `Attributes` list. */
const attributeToNbt = (name: string, value: StoredPlayerAttribute): NBTTagCompound => {
    const attribute = new NBTTagCompound('');
    attribute.addValue('Name', new Types.StringVal(name));
    attribute.addValue('Base', new Types.FloatVal(value.base));
    attribute.addValue('Current', new Types.FloatVal(value.current));
    attribute.addValue('Min', new Types.FloatVal(value.min));
    attribute.addValue('Max', new Types.FloatVal(value.max));
    return attribute;
};

/** Bedrock's `Attributes` list, using the attributes the player actually carries. */
const attributesToNbt = (data: WorldPlayerData): Set<NBTTagCompound> => {
    const values: Record<string, StoredPlayerAttribute> = { ...(data.attributes ?? {}) };
    if (data.attributes === undefined) {
        const add = (
            name: string,
            value: number | undefined,
            bounds: (typeof ATTRIBUTE_BOUNDS)[keyof typeof ATTRIBUTE_BOUNDS]
        ): void => {
            if (value === undefined) return;
            values[name] = { ...bounds, base: value, current: value };
        };
        add(ATTRIBUTE_NAMES.health, data.health, ATTRIBUTE_BOUNDS.health);
        add(ATTRIBUTE_NAMES.food, data.food, ATTRIBUTE_BOUNDS.food);
        add(ATTRIBUTE_NAMES.saturation, data.saturation, ATTRIBUTE_BOUNDS.saturation);
        add(ATTRIBUTE_NAMES.level, data.experience?.level, ATTRIBUTE_BOUNDS.level);
        add(ATTRIBUTE_NAMES.progress, data.experience?.progress, ATTRIBUTE_BOUNDS.progress);
    }

    const list = new Set<NBTTagCompound>();
    for (const [name, value] of Object.entries(values)) list.add(attributeToNbt(name, value));

    return list;
};

/** Every attribute in the record, by its namespaced identifier. */
const attributesFromNbt = (nbt: NBTTagCompound): Record<string, StoredPlayerAttribute> => {
    const values: Record<string, StoredPlayerAttribute> = {};
    for (const entry of compoundsIn(nbt, 'Attributes')) {
        const name = entry.getString('Name', '');
        if (name === '') continue;

        const base = entry.getFloat('Base', 0);
        values[name] = {
            min: entry.getFloat('Min', 0),
            max: entry.getFloat('Max', base),
            base,
            current: entry.getFloat('Current', base)
        };
    }
    return values;
};

/** Values the older, explicit player record fields carry. */
const legacyAttributesFrom = (
    attributes: Readonly<Record<string, StoredPlayerAttribute>>
): Partial<Record<keyof typeof ATTRIBUTE_NAMES, number>> => {
    const values: Partial<Record<keyof typeof ATTRIBUTE_NAMES, number>> = {};
    const health = attributes[ATTRIBUTE_NAMES.health]?.current;
    const food = attributes[ATTRIBUTE_NAMES.food]?.current;
    const saturation = attributes[ATTRIBUTE_NAMES.saturation]?.current;
    const level = attributes[ATTRIBUTE_NAMES.level]?.current;
    const progress = attributes[ATTRIBUTE_NAMES.progress]?.current;
    if (health !== undefined) values.health = health;
    if (food !== undefined) values.food = food;
    if (saturation !== undefined) values.saturation = saturation;
    if (level !== undefined) values.level = level;
    if (progress !== undefined) values.progress = progress;
    return values;
};

/** Everything a player carries, as the four lists and the selected slot Bedrock writes. */
const inventoryToNbt = (root: NBTTagCompound, inventory: StoredInventory | undefined): void => {
    if (inventory === undefined) return;

    for (const [field, tag] of Object.entries(CONTAINER_TAGS)) {
        root.addValue(tag, itemSlotsToNbt(inventory[field as keyof typeof CONTAINER_TAGS]));
    }
    root.addValue('SelectedInventorySlot', new Types.NumberVal(inventory.handSlot));
};

/** The carried state read back, or undefined when the record holds no inventory at all. */
const inventoryFromNbt = (root: NBTTagCompound): StoredInventory | undefined => {
    if (!root.has(CONTAINER_TAGS.items)) return undefined;

    return {
        items: containerFromNbt(root, CONTAINER_TAGS.items, CONTAINER_SIZES.items),
        handSlot: root.getNumber('SelectedInventorySlot', 0),
        armor: containerFromNbt(root, CONTAINER_TAGS.armor, CONTAINER_SIZES.armor),
        offhand: containerFromNbt(root, CONTAINER_TAGS.offhand, CONTAINER_SIZES.offhand),
        enderChest: containerFromNbt(root, CONTAINER_TAGS.enderChest, CONTAINER_SIZES.enderChest)
    };
};

/**
 * Bedrock's own tags for a player's spawn point.
 *
 * `SpawnX`, `SpawnY` and `SpawnZ` are what the game writes, and `SpawnDimension` is the numeric
 * dimension beside them. Whether the point was forced is not a thing Bedrock records - it has no
 * `/spawnpoint` that sets one - so that flag goes under {@link SAVED_TAG} with the dimension's
 * namespaced identifier, which is what this server addresses a world by.
 */
const SPAWN_TAGS = { x: 'SpawnX', y: 'SpawnY', z: 'SpawnZ', dimension: 'SpawnDimension' } as const;

/** Bedrock's tag for the dimension the player is in. */
const DIMENSION_TAG = 'DimensionId';

/** Bedrock's tag for the ticks since the player last slept, which its insomnia counts. */
const TIME_SINCE_REST_TAG = 'TimeSinceRest';

/** Bedrock's tag for whether the player has watched the end credits. */
const SEEN_CREDITS_TAG = 'HasSeenCredits';

/**
 * The root tags this codec writes, and therefore the only ones it takes out of the remainder it
 * hands back as `persistentNbt`. Java's `seenCredits` is read, so it is the codec's too.
 */
const WRITTEN_TAGS: ReadonlySet<string> = new Set([
    'NameTag',
    'PlayerGameType',
    'Pos',
    'Rotation',
    'Attributes',
    ...Object.values(CONTAINER_TAGS),
    'SelectedInventorySlot',
    'PortalCooldown',
    SEEN_CREDITS_TAG,
    'seenCredits',
    TIME_SINCE_REST_TAG,
    DIMENSION_TAG,
    ...Object.values(SPAWN_TAGS),
    SAVED_TAG
]);

/** The root tags the codec did not write, as a compound, or undefined when there are none. */
const remainderOf = (nbt: NBTTagCompound): NBTTagCompound | undefined => {
    const kept = new NBTTagCompound('');
    for (const [key, value] of nbt.entries()) if (!WRITTEN_TAGS.has(key)) kept.children.set(key, value);
    return kept.entries().next().done === true ? undefined : kept;
};

/** The record's own tags as the root the codec writes into, or an empty root without them. */
const rootOf = (data: WorldPlayerData): NBTTagCompound => {
    const root = new NBTTagCompound('');
    const kept = data.persistentNbt === undefined ? undefined : nbtOfBase64(data.persistentNbt);
    if (kept !== undefined)
        for (const [key, value] of kept.entries()) if (!WRITTEN_TAGS.has(key)) root.children.set(key, value);
    return root;
};

/**
 * Whether the record says the credits were seen: Bedrock's own tag when it is there, Java's
 * `seenCredits` for a record another writer filed, and undefined for a record naming neither.
 */
const seenCreditsFromNbt = (nbt: NBTTagCompound): boolean | undefined => {
    if (nbt.has(SEEN_CREDITS_TAG)) return nbt.getByte(SEEN_CREDITS_TAG, 0) === 1;
    return nbt.has('seenCredits') ? nbt.getByte('seenCredits', 0) === 1 : undefined;
};

/**
 * The Java id a dimension tag pair names: the saved string when there is one, otherwise the
 * dimension Bedrock's integer stands for.
 */
const dimensionFromNbt = (
    saved: string | undefined,
    bedrockId: number | undefined,
    known: readonly DimensionType[]
): string | undefined => {
    if (saved !== undefined && saved !== '') return saved;
    return bedrockId === undefined ? undefined : javaIdOf(bedrockId, known);
};

/** The spawn point as the record carries it, out of whichever half of it is there. */
const spawnFromNbt = (
    root: NBTTagCompound,
    saved: NBTTagCompound | null,
    known: readonly DimensionType[]
): StoredSpawnPoint | undefined => {
    const dimension = dimensionFromNbt(
        saved?.getString('spawnDimension', ''),
        root.has(SPAWN_TAGS.dimension) ? root.getNumber(SPAWN_TAGS.dimension, 0) : undefined,
        known
    );
    if (dimension === undefined || !root.has(SPAWN_TAGS.x)) return undefined;

    return {
        x: root.getNumber(SPAWN_TAGS.x, 0),
        y: root.getNumber(SPAWN_TAGS.y, 0),
        z: root.getNumber(SPAWN_TAGS.z, 0),
        dimension,
        ...(saved?.getByte('spawnForced', 0) === 1 ? { forced: true } : {})
    };
};

/**
 * A player data record as the compound stored under `player_server_<key>`.
 *
 * @param known - The level's dimension types, which give a custom dimension its integer. Left
 *   out, only the vanilla three get one.
 */
export const playerDataToNbt = (data: WorldPlayerData, known: KnownDimensions = []): NBTTagCompound => {
    const types = Array.from(known);
    const root = rootOf(data);
    root.addValue('NameTag', new Types.StringVal(data.username ?? ''));
    root.addValue('PlayerGameType', new Types.NumberVal(getGametypeId(data.gamemode)));
    root.addValue('Pos', floatList([data.position.x, data.position.y, data.position.z]));
    root.addValue('Rotation', floatList([data.position.yaw, data.position.pitch]));
    root.addValue('Attributes', attributesToNbt(data));
    inventoryToNbt(root, data.inventory);

    if (data.portalCooldown !== undefined) root.addValue('PortalCooldown', new Types.NumberVal(data.portalCooldown));
    if (data.seenCredits !== undefined) root.addValue(SEEN_CREDITS_TAG, new Types.ByteVal(data.seenCredits ? 1 : 0));
    if (data.timeSinceRest !== undefined) root.addValue(TIME_SINCE_REST_TAG, new Types.NumberVal(data.timeSinceRest));
    const dimensionId = data.dimension === undefined ? undefined : bedrockIdOf(data.dimension, types);
    if (dimensionId !== undefined) root.addValue(DIMENSION_TAG, new Types.NumberVal(dimensionId));
    if (data.spawn !== undefined) {
        root.addValue(SPAWN_TAGS.x, new Types.NumberVal(Math.floor(data.spawn.x)));
        root.addValue(SPAWN_TAGS.y, new Types.NumberVal(Math.floor(data.spawn.y)));
        root.addValue(SPAWN_TAGS.z, new Types.NumberVal(Math.floor(data.spawn.z)));
        const spawnDimensionId = bedrockIdOf(data.spawn.dimension, types);
        if (spawnDimensionId !== undefined) root.addValue(SPAWN_TAGS.dimension, new Types.NumberVal(spawnDimensionId));
    }

    const saved = new NBTTagCompound(SAVED_TAG);
    if (data.uuid !== undefined) saved.addValue('uuid', new Types.StringVal(data.uuid));
    if (data.username !== undefined) saved.addValue('username', new Types.StringVal(data.username));
    saved.addValue('gamemode', new Types.StringVal(data.gamemode));
    if (data.enchantmentSeed !== undefined) {
        saved.addValue('enchantmentSeed', new Types.NumberVal(data.enchantmentSeed));
    }
    if (data.savedAt !== undefined) saved.addValue('savedAt', new Types.DoubleVal(data.savedAt));
    if (data.flying !== undefined) saved.addValue('flying', new Types.ByteVal(data.flying ? 1 : 0));
    if (data.attributes !== undefined) saved.addValue('attributes', new Types.ByteVal(1));
    if (data.dimension !== undefined) saved.addValue('dimension', new Types.StringVal(data.dimension));
    if (data.spawn !== undefined) {
        saved.addValue('spawnDimension', new Types.StringVal(data.spawn.dimension));
        saved.addValue('spawnForced', new Types.ByteVal(data.spawn.forced === true ? 1 : 0));
    }
    if (data.advancements !== undefined) {
        // JSON under one string tag, for the reason `contentRecord.ts` gives: Bedrock has no
        // schema for advancement progress, and inventing an NBT width per field would lose the
        // difference between 1 and 1.0 on the way back.
        saved.addValue('advancements', new Types.StringVal(JSON.stringify(data.advancements)));
    }
    // JSON too, for the same reason, and so an empty book is written and reads back as one.
    if (data.recipeBook !== undefined)
        saved.addValue('recipeBook', new Types.StringVal(JSON.stringify(data.recipeBook)));
    if (data.recipeBookSettings !== undefined)
        saved.addValue('recipeBookSettings', new Types.StringVal(JSON.stringify(data.recipeBookSettings)));
    if (data.recipeBookHighlight !== undefined)
        saved.addValue('recipeBookHighlight', new Types.StringVal(JSON.stringify(data.recipeBookHighlight)));
    // Each total by its criterion name, as the advancements are kept: Bedrock has no tag of its own for them.
    if (data.statistics !== undefined)
        saved.addValue('statistics', new Types.StringVal(JSON.stringify(data.statistics)));

    const position = new NBTTagCompound('position');
    position.addValue('x', new Types.DoubleVal(data.position.x));
    position.addValue('y', new Types.DoubleVal(data.position.y));
    position.addValue('z', new Types.DoubleVal(data.position.z));
    position.addValue('pitch', new Types.DoubleVal(data.position.pitch));
    position.addValue('yaw', new Types.DoubleVal(data.position.yaw));
    position.addValue('headYaw', new Types.DoubleVal(data.position.headYaw));
    saved.addChild(position);
    root.addChild(saved);

    return root;
};

/**
 * A stored compound back as a player data record.
 *
 * @param known - The level's dimension types, which name a custom dimension's integer on a
 *   record without the Java id beside it. Left out, only the vanilla three are named.
 */
export const playerDataFromNbt = (nbt: NBTTagCompound, known: KnownDimensions = []): WorldPlayerData => {
    const types = Array.from(known);
    const saved = nbt.getCompound(SAVED_TAG, false);
    const savedPosition = saved?.getCompound('position', false);
    const position = numbersIn(nbt, 'Pos');
    const rotation = numbersIn(nbt, 'Rotation');
    const gameMode = saved?.getString('gamemode', '') || gamemodeName(nbt.getNumber('PlayerGameType', 0));
    const username = saved?.getString('username', nbt.getString('NameTag', '')) ?? '';
    const attributes = attributesFromNbt(nbt);
    const legacyAttributes = legacyAttributesFrom(attributes);
    const inventory = inventoryFromNbt(nbt);
    const advancements = saved?.getString('advancements', '') ?? '';
    const recipeBook = saved?.has('recipeBook') ? parseRecipeBook(saved.getString('recipeBook', '')) : undefined;
    const recipeBookSettings = saved?.has('recipeBookSettings')
        ? parseRecipeBookSettings(saved.getString('recipeBookSettings', ''))
        : undefined;
    const recipeBookHighlight = saved?.has('recipeBookHighlight')
        ? parseRecipeBook(saved.getString('recipeBookHighlight', ''))
        : undefined;
    const statistics = saved?.has('statistics') ? parseStatistics(saved.getString('statistics', '')) : undefined;
    const spawn = spawnFromNbt(nbt, saved, types);
    const dimension = dimensionFromNbt(
        saved?.getString('dimension', ''),
        nbt.has(DIMENSION_TAG) ? nbt.getNumber(DIMENSION_TAG, 0) : undefined,
        types
    );
    const seenCredits = seenCreditsFromNbt(nbt);
    const remainder = remainderOf(nbt);

    return {
        ...(saved?.has('uuid') ? { uuid: saved.getString('uuid', '') } : {}),
        ...(username.length > 0 ? { username } : {}),
        gamemode: gameMode,
        position: {
            x: savedPosition?.getDouble('x', position[0] ?? 0) ?? position[0] ?? 0,
            y: savedPosition?.getDouble('y', position[1] ?? 0) ?? position[1] ?? 0,
            z: savedPosition?.getDouble('z', position[2] ?? 0) ?? position[2] ?? 0,
            pitch: savedPosition?.getDouble('pitch', rotation[1] ?? 0) ?? rotation[1] ?? 0,
            yaw: savedPosition?.getDouble('yaw', rotation[0] ?? 0) ?? rotation[0] ?? 0,
            headYaw: savedPosition?.getDouble('headYaw', rotation[0] ?? 0) ?? rotation[0] ?? 0
        },
        ...(dimension === undefined ? {} : { dimension }),
        ...(saved?.has('enchantmentSeed') ? { enchantmentSeed: saved.getNumber('enchantmentSeed', 0) } : {}),
        ...(saved?.has('flying') ? { flying: saved.getByte('flying', 0) === 1 } : {}),
        ...(saved?.has('attributes') || Object.keys(attributes).some((name) => !LEGACY_ATTRIBUTE_NAMES.has(name))
            ? { attributes }
            : {}),
        ...(advancements === '' ? {} : { advancements: parseAdvancements(advancements) }),
        ...(recipeBook === undefined ? {} : { recipeBook }),
        ...(recipeBookSettings === undefined ? {} : { recipeBookSettings }),
        ...(recipeBookHighlight === undefined ? {} : { recipeBookHighlight }),
        ...(statistics === undefined ? {} : { statistics }),
        ...(spawn === undefined ? {} : { spawn }),
        ...(nbt.has('PortalCooldown') ? { portalCooldown: nbt.getNumber('PortalCooldown', 0) } : {}),
        ...(seenCredits === undefined ? {} : { seenCredits }),
        ...(nbt.has(TIME_SINCE_REST_TAG) ? { timeSinceRest: nbt.getNumber(TIME_SINCE_REST_TAG, 0) } : {}),
        ...(remainder === undefined ? {} : { persistentNbt: nbtBase64Of(remainder) }),
        ...(saved?.has('savedAt') ? { savedAt: saved.getDouble('savedAt', 0) } : {}),
        ...(inventory === undefined ? {} : { inventory }),
        ...(legacyAttributes.health === undefined ? {} : { health: legacyAttributes.health }),
        ...(legacyAttributes.food === undefined ? {} : { food: legacyAttributes.food }),
        ...(legacyAttributes.saturation === undefined ? {} : { saturation: legacyAttributes.saturation }),
        ...(legacyAttributes.level === undefined && legacyAttributes.progress === undefined
            ? {}
            : { experience: { level: legacyAttributes.level ?? 0, progress: legacyAttributes.progress ?? 0 } })
    };
};

/** The recipe book settings out of their JSON tag, each book a tag left out closed and unfiltered. */
const parseRecipeBookSettings = (encoded: string): RecipeBookSettings | undefined => {
    try {
        return storedRecipeBookSettings(JSON.parse(encoded));
    } catch {
        return undefined;
    }
};

/**
 * The recipe book out of its JSON tag: the strings of the array, or undefined when the tag holds
 * no array, which reads as a record without a book.
 */
const parseRecipeBook = (encoded: string): readonly string[] | undefined => {
    try {
        const parsed: unknown = JSON.parse(encoded);
        return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : undefined;
    } catch {
        return undefined;
    }
};

/**
 * The statistics out of their JSON tag: each number by its criterion name, or undefined when the
 * tag holds no object. `loadStatistics` drops a total that is not a count.
 */
const parseStatistics = (encoded: string): Readonly<Record<string, number>> | undefined => {
    try {
        const parsed: unknown = JSON.parse(encoded);
        if (!isRecord(parsed)) return undefined;
        return Object.fromEntries(
            Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
        );
    } catch {
        return undefined;
    }
};

/**
 * The advancement progress out of its JSON tag.
 *
 * Parsed JSON is a boundary the compiler cannot see. A tag some other writer put there under
 * the same name costs the progress and nothing else, which beats refusing to load the player.
 */
const parseAdvancements = (encoded: string): WorldPlayerData['advancements'] => {
    try {
        const parsed: unknown = JSON.parse(encoded);
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
            ? (parsed as WorldPlayerData['advancements'])
            : undefined;
    } catch {
        return undefined;
    }
};
