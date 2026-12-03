/**
 * How a boat, raft or minecart takes blows and breaks, transcribed from Java's `VehicleEntity`.
 *
 * Bedrock's boats and minecarts declare no `minecraft:health` and their loot tables are empty:
 * both editions break them in engine code. Java's `VehicleEntity.hurtServer` adds ten times each
 * blow to the vehicle's damage, and past 40 `destroy` removes it and drops its item:
 * `AbstractBoat.getDropItem` names the boat after its own wood, and each minecart drops the item
 * that places it. `AbstractBoat.tick` and `AbstractMinecart.tick` take a point off the damage
 * every tick, so a vehicle breaks under blows that come fast enough: five punches in a row, or
 * one sword swing.
 *
 * @javaSee VehicleEntity.hurtServer
 */

/** `VehicleEntity.hurtServer` adds the blow times this to the damage. */
export const VEHICLE_DAMAGE_PER_POINT = 10;

/** `VehicleEntity.hurtServer` destroys the vehicle once its damage is above this. */
export const VEHICLE_BREAK_DAMAGE = 40;

/** `AbstractBoat.tick` takes this much damage off every tick. */
export const VEHICLE_DAMAGE_DECAY_PER_TICK = 1;

/** The Bedrock entities this rule breaks, each with the item names of its boat and its raft. */
const BOAT_ITEMS: Readonly<Record<string, { readonly boat: string; readonly raft: string }>> = {
    'minecraft:boat': { boat: 'boat', raft: 'raft' },
    'minecraft:chest_boat': { boat: 'chest_boat', raft: 'chest_raft' }
};

/** The wood a boat without a variant is made of, as `EntityType.OAK_BOAT` is. */
const DEFAULT_WOOD = 'oak';

/** Bamboo builds rafts rather than boats. */
const RAFT_WOOD = 'bamboo';

/** Whether an entity is a boat, chest boat, raft or chest raft, by its Bedrock identifier. */
export const isBoat = (identifier: string): boolean => BOAT_ITEMS[identifier] !== undefined;

/** The type families of the vehicles this rule breaks: Java's `VehicleEntity` subclasses. */
const VEHICLE_FAMILIES: readonly string[] = ['boat', 'minecart'];

/** Whether this rule breaks an entity of these type families, which is a boat or a minecart. */
export const isBreakableVehicle = (families: readonly string[]): boolean =>
    families.some((family) => VEHICLE_FAMILIES.includes(family));

/**
 * The item a destroyed vehicle drops: a boat's of its own wood, and the item a minecart is placed
 * with, which Bedrock names as the minecart entity, as each minecart's `getDropItem` returns its
 * own item.
 * @param identifier - The Bedrock entity.
 * @param families - Its type families.
 * @param variant - The wood a boat's placing item named, kept in its spawn data.
 * @javaSee MinecartChest.getDropItem
 */
export const vehicleItemOf = (identifier: string, families: readonly string[], variant: unknown): string | undefined =>
    boatItemOf(identifier, variant) ?? (families.includes('minecart') ? identifier : undefined);

/**
 * The item a destroyed boat drops: `AbstractBoat.getDropItem`, the boat item of its own wood.
 * @param identifier - The Bedrock entity, `minecraft:boat` or `minecraft:chest_boat`.
 * @param variant - The wood the placing item named, such as `acacia`, kept in the spawn data.
 * @returns The item identifier, such as `minecraft:acacia_chest_boat`, or undefined for an entity
 *   that is no boat.
 */
export const boatItemOf = (identifier: string, variant: unknown): string | undefined => {
    const names = BOAT_ITEMS[identifier];
    if (names === undefined) return undefined;
    const wood = typeof variant === 'string' && variant.length > 0 ? variant : DEFAULT_WOOD;
    return `minecraft:${wood}_${wood === RAFT_WOOD ? names.raft : names.boat}`;
};

/**
 * What one blow does to a vehicle's damage.
 * @param damage - The damage it had.
 * @param amount - The blow, in half-hearts.
 * @returns The damage it has now, and whether that breaks it.
 */
export const vehicleBlow = (
    damage: number,
    amount: number
): { readonly damage: number; readonly destroyed: boolean } => {
    const next = damage + amount * VEHICLE_DAMAGE_PER_POINT;
    return { damage: next, destroyed: next > VEHICLE_BREAK_DAMAGE };
};
