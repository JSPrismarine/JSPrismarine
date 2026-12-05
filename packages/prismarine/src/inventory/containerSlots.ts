/**
 * Which slot of a block's own inventory each `Container Name` on an `ItemStackRequest` points at.
 *
 * `editions/bedrock/workstationContainers.ts` answers the same question for the enchanting table
 * and the anvil, whose two slots belong to the player rather than to the block. This module answers it
 * for the blocks that store something: a chest's 27 slots, a furnace's input, fuel and output,
 * a brewing stand's three bottles and its ingredient and fuel.
 *
 * The client does not number a block's slots in one flat run. A chest names its whole range
 * under one container and numbers the slots inside it, while a furnace gives each of its three
 * slots a container of its own. So the table below is a list of segments per screen: a
 * container name, the block slot its first slot is, and how many slots follow. A screen whose
 * range is open ended - every storage screen - declares no count and takes the block's own slot
 * count instead.
 *
 * The block slot numbering is the block's own, which `OpenContainerSlots` reads and writes: a
 * furnace is input, fuel, output, and a brewing stand is three bottles, then the ingredient, then
 * the fuel. The client numbers a brewing stand's slots another way, the ingredient first and the
 * bottles after it, so a run can start at a client slot other than its block slot.
 */
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';

/** One run of a screen's slots that the client names under a single container. */
interface SlotSegment {
    /**
     * The `Container Name` the client uses for this run.
     *
     * More than one for a storage screen: a barrel and a shulker box each have a name of their
     * own beside `LEVEL_ENTITY_CONTAINER`, and which one a client sends is not worth guessing
     * at, so all of them resolve onto the same slots.
     */
    readonly containers: readonly ContainerUiId[];
    /** The first slot index this run addresses in the block inventory. */
    readonly first: number;
    /** How many slots are in the run, or undefined for "the rest of the block's slots". */
    readonly count?: number;
    /** The slot the client numbers the run's first slot by, when it is not {@link first}. */
    readonly wire?: number;
}

/** The container names a plain storage screen answers to, in the order a response prefers. */
const STORAGE_CONTAINERS = [
    ContainerUiId.LEVEL_ENTITY_CONTAINER,
    ContainerUiId.BARREL_CONTAINER,
    ContainerUiId.SHULKER_BOX_CONTAINER
] as const;

/** One whole block's worth of slots under the storage container names. */
const STORAGE: readonly SlotSegment[] = [{ containers: STORAGE_CONTAINERS, first: 0 }];

/** A furnace's three, with the ingredient container differing per furnace kind. */
const furnace = (ingredient: ContainerUiId): readonly SlotSegment[] => [
    { containers: [ingredient], first: 0, count: 1 },
    { containers: [ContainerUiId.FURNACE_FUEL_CONTAINER], first: 1, count: 1 },
    { containers: [ContainerUiId.FURNACE_RESULT_CONTAINER], first: 2, count: 1 }
];

/** How each screen's slots are named, by the screen. A screen absent here stores nothing. */
const SEGMENTS: Partial<Record<WindowTypes, readonly SlotSegment[]>> = {
    [WindowTypes.CONTAINER]: STORAGE,
    [WindowTypes.DISPENSER]: STORAGE,
    [WindowTypes.DROPPER]: STORAGE,
    [WindowTypes.HOPPER]: STORAGE,
    [WindowTypes.DECORATED_POT]: STORAGE,
    // A crafter's screen names its grid as a storage block's, not under a crafter's own name.
    // @bdsSee crafter-disabled-slot
    [WindowTypes.CRAFTER]: [{ containers: [ContainerUiId.LEVEL_ENTITY_CONTAINER], first: 0 }],
    // A mount's screen names its saddle as slot 0 and its armor as 1, the screen's own order.
    // @bdsSee ride-horse
    [WindowTypes.HORSE]: [{ containers: [ContainerUiId.HORSE_EQUIP_CONTAINER], first: 0 }],
    [WindowTypes.FURNACE]: furnace(ContainerUiId.FURNACE_INGREDIENT_CONTAINER),
    [WindowTypes.BLAST_FURNACE]: furnace(ContainerUiId.BLAST_FURNACE_INGREDIENT_CONTAINER),
    [WindowTypes.SMOKER]: furnace(ContainerUiId.SMOKER_INGREDIENT_CONTAINER),
    // The client numbers the ingredient 0 and the bottles 1 to 3. @bdsSee brewing-stand-slots
    [WindowTypes.BREWING_STAND]: [
        { containers: [ContainerUiId.BREWING_STAND_RESULT_CONTAINER], first: 0, count: 3, wire: 1 },
        { containers: [ContainerUiId.BREWING_STAND_INPUT_CONTAINER], first: 3, count: 1, wire: 0 },
        { containers: [ContainerUiId.BREWING_STAND_FUEL_CONTAINER], first: 4, count: 1 }
    ]
};

/** Whether a screen draws slots the block itself stores. */
export const screenStoresSlots = (screen: WindowTypes): boolean => SEGMENTS[screen] !== undefined;

/**
 * The block slot one request names, or null when the request names something else.
 *
 * @param screen - The `Container Type` the client has open.
 * @param containerId - The `Container Name` off the request.
 * @param slotId - The slot, as the client numbers it.
 * @param size - How many slots the block has, which bounds an open-ended segment.
 */
export const blockSlotOf = (screen: WindowTypes, containerId: number, slotId: number, size: number): number | null => {
    const segments = SEGMENTS[screen];
    if (segments === undefined) return null;
    if (!Number.isInteger(slotId) || slotId < 0) return null;

    for (const segment of segments) {
        if (!segment.containers.includes(containerId)) continue;

        const wire = segment.wire ?? segment.first;
        const slot = segment.first + slotId - wire;
        const end = segment.count === undefined ? size : Math.min(size, segment.first + segment.count);
        return slotId >= wire && slot < end ? slot : null;
    }

    return null;
};

/** What the client calls one block slot, which is what an `ItemStackResponse` has to answer in. */
export const blockSlotName = (screen: WindowTypes, slot: number): { containerId: number; slotId: number } => {
    const segments = SEGMENTS[screen] ?? STORAGE;

    for (const segment of segments) {
        if (slot < segment.first) continue;
        if (segment.count !== undefined && slot >= segment.first + segment.count) continue;

        // The first name of the run: a response has to pick one, and `LEVEL_ENTITY_CONTAINER`
        // is the one every storage screen answers to. Slot indices stay absolute within the
        // screen, even when it gives each run its own container name.
        return {
            containerId: segment.containers[0] ?? ContainerUiId.LEVEL_ENTITY_CONTAINER,
            slotId: (segment.wire ?? segment.first) + slot - segment.first
        };
    }

    return { containerId: ContainerUiId.LEVEL_ENTITY_CONTAINER, slotId: slot };
};

/**
 * The mount screen slot a request names under `LEVEL_ENTITY_CONTAINER`, or null for another name
 * or a slot the screen does not show. A Bedrock client numbers those slots as the mount's own
 * container does, the donkey's saddle at 0 and its chest after it and the llama's carpet at 0
 * and its chest after it, where the screen lays them out saddle, armor, then chest.
 *
 * @param slots - The mount's container slot behind each screen slot, as `OpenMount.slots` lists them.
 * @param containerId - The `Container Name` off the request.
 * @param slotId - The slot, as the client numbers it.
 * @bdsSee chest-donkey
 * @bdsSee chest-llama
 */
export const mountScreenSlotOf = (
    slots: readonly (number | undefined)[],
    containerId: number,
    slotId: number
): number | null => {
    if (containerId !== ContainerUiId.LEVEL_ENTITY_CONTAINER || !Number.isInteger(slotId)) return null;
    const screenSlot = slots.indexOf(slotId);
    return screenSlot < 0 ? null : screenSlot;
};

/**
 * The slots of a mount's screen as a Bedrock client's window numbers them, the mount's own
 * container order, from the screen's order: a slot the mount lacks drops out and the window runs
 * to the mount's last container slot it shows.
 *
 * @param slots - The mount's container slot behind each screen slot, as `OpenMount.slots` lists them.
 * @param items - What each screen slot holds, in the screen's order.
 * @param empty - What a window slot no screen slot fills holds.
 * @bdsSee chest-donkey
 */
export const mountWindowOrder = <T>(slots: readonly (number | undefined)[], items: readonly T[], empty: T): T[] => {
    const shown = slots.filter((slot): slot is number => slot !== undefined);
    const ordered = Array.from({ length: shown.length === 0 ? 0 : Math.max(...shown) + 1 }, () => empty);
    for (const [screenSlot, slot] of slots.entries()) {
        const held = items[screenSlot];
        if (slot !== undefined && held !== undefined) ordered[slot] = held;
    }
    return ordered;
};

/**
 * A block's slots in the order the client numbers them, for showing them all at once: the block's
 * own order, but for a brewing stand's, whose ingredient comes first.
 * @param screen - The screen the block's slots are shown in.
 * @param slots - The block's slots, in its own order.
 */
export const clientSlotOrder = <T>(screen: WindowTypes, slots: readonly T[]): T[] => {
    const ordered = [...slots];
    for (const [slot, held] of slots.entries()) ordered[blockSlotName(screen, slot).slotId] = held;
    return ordered;
};
