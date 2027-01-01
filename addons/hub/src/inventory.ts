/**
 * Putting a level's items on a player, and reading a player's items into the config file's form.
 */
import type { Container, EntityEquippableComponent, Player } from '@minecraft/server';
import { EnchantmentType, EquipmentSlot, ItemLockMode, ItemStack } from '@minecraft/server';

import type { InventorySettings, LayoutItem, WornSlot } from './levels.ts';
import { clearsOnArrival, WORN_SLOTS } from './levels.ts';

/** The Script API's name of each worn slot. */
const EQUIPMENT: Readonly<Record<WornSlot, EquipmentSlot>> = {
    head: EquipmentSlot.Head,
    chest: EquipmentSlot.Chest,
    legs: EquipmentSlot.Legs,
    feet: EquipmentSlot.Feet,
    offhand: EquipmentSlot.Offhand
};

/** The parts of an inventory two levels can share apart from each other, as `player-data-groups` names them. */
const PARTS = ['inventory', 'armor', 'offhand'] as const;

/** Makes the stack an item of a layout describes. @throws For an item or enchantment the server lacks. */
const stackOf = ({ item, amount, name, lore, lock, keepOnDeath, enchantments }: LayoutItem): ItemStack => {
    const stack = new ItemStack(item);
    stack.amount = Math.min(amount, stack.maxAmount);
    if (name !== undefined) stack.nameTag = name;
    if (lore !== undefined) stack.setLore([...lore]);
    if (lock !== undefined) stack.lockMode = ItemLockMode[lock];
    if (keepOnDeath !== undefined) stack.keepOnDeath = keepOnDeath;
    const enchantable = stack.getComponent('minecraft:enchantable');
    for (const [id, level] of Object.entries(enchantments ?? {}))
        enchantable?.addEnchantment({ type: new EnchantmentType(id), level });
    return stack;
};

/** Everything a layout keeps of a stack but where it is and how many, to tell two alike. */
const kindOf = (stack: ItemStack): string => {
    const { enchantments = {}, ...kind } = itemFile(0, stack);
    return JSON.stringify([{ ...kind, amount: 0 }, Object.entries(enchantments).sort()]);
};

/** Claims the stack in a slot for an item of the same kind, and fills it up. @returns Whether it was one. */
const topUp = (container: Container, slot: number, stack: ItemStack, kind: string, claimed: Set<number>): boolean => {
    const held = container.getItem(slot);
    if (held === undefined || kindOf(held) !== kind) return false;
    if (held.amount < stack.amount) {
        held.amount = stack.amount;
        container.setItem(slot, held);
    }
    claimed.add(slot);
    return true;
};

/**
 * Puts one item where the layout has it. Something of the player's own stays where it is: the item
 * then goes in a free slot, and an item they already hold is topped up and not given twice.
 * @param slot - The slot the layout names, or undefined for an item whose worn slot is taken.
 * @param claimed - The slots that hold an item of the layout already, which each count for one.
 */
const place = (container: Container, slot: number | undefined, stack: ItemStack, claimed: Set<number>): void => {
    const slots = Array.from({ length: container.size }, (_, index) => index).filter((index) => !claimed.has(index));
    if (slot !== undefined && slots.includes(slot)) slots.unshift(slot);
    const kind = kindOf(stack);
    for (const index of slots) {
        if (topUp(container, index, stack, kind, claimed)) return;
    }
    const free = slots.find((index) => container.getItem(index) === undefined);
    if (free === undefined) return;
    container.setItem(free, stack);
    claimed.add(free);
};

/** What {@link arrangeInventory} needs to know of the move that brought the player. */
export interface InventoryArrival {
    readonly here: InventorySettings | undefined;
    readonly from: InventorySettings | undefined;
    readonly moved: boolean;
    /** The parts of the record the level they left shares with this one. */
    readonly shared: readonly string[];
}

/**
 * Empties what an arriving player should not hold here, and gives them the level's items.
 * @param report - Hears of each item the server could not make.
 */
export const arrangeInventory = (
    player: Player,
    { here, from, moved, shared }: InventoryArrival,
    report: (problem: string) => void
): void => {
    const container = player.getComponent('minecraft:inventory')?.container;
    const worn: EntityEquippableComponent | undefined = player.getComponent('minecraft:equippable');
    for (const part of PARTS) {
        if (!clearsOnArrival({ here, from, moved, shared: shared.includes(part) })) continue;
        if (part === 'inventory') container?.clearAll();
        else
            for (const slot of WORN_SLOTS)
                if ((slot === 'offhand') === (part === 'offhand')) worn?.setEquipment(EQUIPMENT[slot]);
    }
    const stacks = (here?.items ?? []).flatMap((item) => {
        try {
            return [{ item, stack: stackOf(item) }];
        } catch (error) {
            report(`${item.item} could not be given: ${error instanceof Error ? error.message : String(error)}`);
            return [];
        }
    });
    const claimed = new Set<number>();
    // The stacks already in their own slots first, so an item that looks for one elsewhere takes none of them.
    const missing = stacks.filter(
        ({ item: { slot }, stack }) =>
            typeof slot !== 'number' ||
            container === undefined ||
            !topUp(container, slot, stack, kindOf(stack), claimed)
    );
    for (const { item, stack } of missing) {
        if (typeof item.slot === 'number') {
            if (container !== undefined) place(container, item.slot, stack, claimed);
            continue;
        }
        const slot = EQUIPMENT[item.slot];
        const wears = worn?.getEquipment(slot);
        if (wears === undefined) {
            if (worn?.setEquipment(slot, stack) === false)
                report(`${item.item} could not be given: it does not go in the ${item.slot} slot`);
        } else if (kindOf(wears) !== kindOf(stack)) {
            if (container !== undefined) place(container, undefined, stack, claimed);
        } else if (wears.amount < stack.amount) worn?.setEquipment(slot, stack);
    }
};

/** An item as the config file spells it. */
const itemFile = (slot: number | WornSlot, stack: ItemStack): LayoutItem => {
    const lore = stack.getLore();
    const enchantments = stack.getComponent('minecraft:enchantable')?.getEnchantments() ?? [];
    return {
        slot,
        item: stack.typeId,
        amount: stack.amount,
        ...(stack.nameTag === undefined || stack.nameTag === '' ? {} : { name: stack.nameTag }),
        ...(lore.length === 0 ? {} : { lore }),
        ...(stack.lockMode === ItemLockMode.none
            ? {}
            : { lock: stack.lockMode === ItemLockMode.slot ? ('slot' as const) : ('inventory' as const) }),
        ...(stack.keepOnDeath ? { keepOnDeath: true } : {}),
        ...(enchantments.length === 0
            ? {}
            : { enchantments: Object.fromEntries(enchantments.map(({ type, level }) => [type.id, level])) })
    };
};

/**
 * A player's items as a layout.
 * @param skip - Names the items to leave out, such as the selector, which the hub gives on its own.
 */
export const readLayout = (player: Player, skip: (stack: ItemStack) => boolean): readonly LayoutItem[] => {
    const items: LayoutItem[] = [];
    const container = player.getComponent('minecraft:inventory')?.container;
    for (let slot = 0; slot < (container?.size ?? 0); slot++) {
        const stack = container?.getItem(slot);
        if (stack !== undefined && !skip(stack)) items.push(itemFile(slot, stack));
    }
    const worn = player.getComponent('minecraft:equippable');
    for (const slot of WORN_SLOTS) {
        const stack = worn?.getEquipment(EQUIPMENT[slot]);
        if (stack !== undefined && !skip(stack)) items.push(itemFile(slot, stack));
    }
    return items;
};
