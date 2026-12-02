/**
 * Which of a crafter's nine slots its player turned off.
 *
 * Both editions keep the state on the crafter's block entity. Java's `CrafterBlockEntity` saves the
 * slots that are off as an int array, `disabled_slots`, and shows them to an open crafter screen as
 * the menu's data slots 0 to 8, 1 for off. Bedrock's `Crafter` block entity keeps a tag of the same
 * name as a short with one bit per slot, which is what its client draws the grid from. The record
 * a behavior reads carries the slots as a list under {@link DISABLED_SLOTS_FIELD}, and
 * `blockentity/contentRecord.ts` writes them back as Bedrock's short.
 */
import type { BlockEntityData, ContentPosition } from '../content/world/adapter';
import type { ContainerViewer } from './containerStore';

/** A crafter's grid is three by three, so a slot runs from 0 to 8. */
export const CRAFTER_SLOTS = 9;

/** The record field holding the slots that are off, in ascending order. */
export const DISABLED_SLOTS_FIELD = 'disabledSlots';

/** Whether a number names one of a crafter's slots. */
export const isCrafterSlot = (slot: number): boolean => Number.isInteger(slot) && slot >= 0 && slot < CRAFTER_SLOTS;

/** The slots a crafter's record has turned off, ignoring anything in the field that names no slot. */
export const disabledSlotsOf = (data: BlockEntityData | undefined): ReadonlySet<number> => {
    const field = data?.[DISABLED_SLOTS_FIELD];
    if (!Array.isArray(field)) return new Set();
    return new Set(field.filter((slot): slot is number => typeof slot === 'number' && isCrafterSlot(slot)));
};

/**
 * The record with one slot turned off or on.
 * @param data - The crafter's record, or undefined for a crafter with none yet.
 * @param slot - The slot, 0 to 8.
 * @param disabled - Whether the slot is now off.
 */
export const withSlotState = (data: BlockEntityData | undefined, slot: number, disabled: boolean): BlockEntityData => {
    const slots = new Set(disabledSlotsOf(data));
    if (disabled) slots.add(slot);
    else slots.delete(slot);
    return { ...data, [DISABLED_SLOTS_FIELD]: [...slots].sort((a, b) => a - b) };
};

/**
 * The slots as Bedrock's `disabled_slots` short: bit `n` set for slot `n` off.
 * @bdsSee toggle-crafter-slot
 */
export const disabledSlotBits = (slots: ReadonlySet<number>): number =>
    [...slots].reduce((bits, slot) => bits | (1 << slot), 0);

/** The slots Bedrock's `disabled_slots` short turns off. */
export const slotsOfDisabledBits = (bits: number): number[] =>
    Array.from({ length: CRAFTER_SLOTS }, (_, slot) => slot).filter((slot) => (bits & (1 << slot)) !== 0);

/**
 * What a crafter's screen shows of its slots, by property id: each slot's id is its index, 1 for
 * off and 0 for on, as the menu's data slots carry them.
 * @javaSee CrafterBlockEntity.isSlotDisabled
 */
export const crafterScreenData = (slots: ReadonlySet<number>): ReadonlyMap<number, number> =>
    new Map(Array.from({ length: CRAFTER_SLOTS }, (_, slot) => [slot, slots.has(slot) ? 1 : 0]));

/**
 * The slots the crafter at a position has turned off, as a player at it reads them.
 * @param player - Whose world the crafter is in.
 * @param at - The crafter.
 */
export const crafterDisabledSlotsAt = (player: ContainerViewer, at: ContentPosition): ReadonlySet<number> => {
    const content = player.getServer().getContent();
    if (content === undefined) return new Set();
    const world = content.world.blockWorld.at(player.getWorld().getDimension().name, player.getWorld().getLevel().name);
    return disabledSlotsOf(world.getBlockData(at));
};
