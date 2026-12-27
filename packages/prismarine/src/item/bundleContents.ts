/**
 * What a bundle holds, read off its stack, how much room is left in it, and the moves that put a
 * stack in or take one out.
 *
 * A bundle keeps its contents in its `minecraft:bundle_contents` component, which the stack's
 * bag holds as a list of Java's item stack templates (`{ id, count, components }`, newest first)
 * once anything sets it, and which the item type gives as an empty list otherwise. A stack in a
 * bundle weighs one over its stack size, so a bundle holds 64 items that stack to 64, 16 that
 * stack to 16 or one that does not stack. A bundle in a bundle weighs a sixteenth more than what
 * it holds.
 *
 * A Java client picks one of the stacks in a bundle's tooltip, and vanilla's next right click on
 * the bundle takes that stack out of it rather than the newest.
 */
import { dropOfItem, itemOfDrop } from '../inventory/persistence';
import { isRecord } from '../utils/isRecord';
import { fitsInsideContainerItems } from './fitsInsideContainerItems';
import type { Item } from './Item';
import { dropOfRolledStack, rolledStackOfDrop } from './lootStack';
import { jsonValue, sameStackComponents } from './stackComponents';

/** The component a bundle keeps its contents in. */
export const BUNDLE_CONTENTS = 'minecraft:bundle_contents';

/** A hive or a nest with bees in it, which fills a bundle on its own. */
const BEES = 'minecraft:bees';

/**
 * An exact weight, as vanilla's `Fraction`. Kept as big integers, so no sum of stack sizes
 * overflows where vanilla's would and refuse the stack.
 */
interface Weight {
    readonly numerator: bigint;
    readonly denominator: bigint;
}

const greatestDivisor = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : greatestDivisor(b, a % b));

const weight = (numerator: bigint, denominator: bigint): Weight => {
    const divisor = greatestDivisor(numerator, denominator) || 1n;
    return { numerator: numerator / divisor, denominator: denominator / divisor };
};

const ZERO = weight(0n, 1n);
const ONE = weight(1n, 1n);

/** What a bundle inside a bundle weighs on top of what it holds. */
const BUNDLE_IN_BUNDLE = weight(1n, 16n);

const plus = (a: Weight, b: Weight): Weight =>
    weight(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);

const times = (a: Weight, count: number): Weight => weight(a.numerator * BigInt(count), a.denominator);

/**
 * The stacks a bundle holds, newest first, in Java's JSON form.
 * @param item - The stack.
 * @returns The stacks, or undefined for an item that is no bundle.
 */
export const bundleContentsOf = (item: Item): readonly unknown[] | undefined => {
    const contents = item.rawComponent(BUNDLE_CONTENTS);
    return Array.isArray(contents) ? contents : undefined;
};

/**
 * One stack a bundle holds, read from its template. An entry that names no item, or one no table
 * knows, is left out.
 * @param entry - The template, `{ id, count, components }`.
 * @param bundle - The bundle, whose content the stack reads its item type from.
 */
const itemOfTemplate = (entry: unknown, bundle: Item): Item | null => {
    if (!isRecord(entry) || typeof entry.id !== 'string') return null;
    const count = typeof entry.count === 'number' ? Math.trunc(entry.count) : 1;
    const components = isRecord(entry.components) ? entry.components : {};
    const meta = typeof entry.meta === 'number' ? { meta: entry.meta } : {};
    const drop = dropOfRolledStack({ id: entry.id, count, ...meta, components: new Map(Object.entries(components)) });
    return itemOfDrop(drop, bundle.getContent());
};

/**
 * A stack as the template a bundle holds it as: its id, its count and its Java components, with
 * the Bedrock aux value beside them for a stack that has one. What a stack keeps that Java has no
 * component for, such as the blocks it may be placed on, is left behind.
 * @javaSee ItemStackTemplate.fromNonEmptyStack(Lnet/minecraft/world/item/ItemStack;)Lnet/minecraft/world/item/ItemStackTemplate;
 */
export const templateOf = (item: Item): Record<string, unknown> => {
    const drop = dropOfItem(item);
    if (drop === undefined) return { id: item.getName(), count: item.getAmount() };
    const { id, count, meta, components } = rolledStackOfDrop(drop);
    const json = jsonValue(components);
    return {
        id,
        count,
        ...(meta === undefined || meta === 0 ? {} : { meta }),
        ...(isRecord(json) && Object.keys(json).length > 0 ? { components: json } : {})
    };
};

/**
 * The stacks a bundle holds, newest first.
 * @param bundle - The stack.
 * @returns The stacks, or undefined for an item that is no bundle.
 * @javaSee BundleContents.items()Ljava/util/List;
 */
export const bundleItemsOf = (bundle: Item): Item[] | undefined =>
    bundleContentsOf(bundle)?.flatMap((entry) => {
        const item = itemOfTemplate(entry, bundle);
        return item === null || item.getAmount() <= 0 ? [] : [item];
    });

/**
 * Whether a stack may go in a bundle: anything but a shulker box.
 * @javaSource BundleContents.canItemBeInBundle
 */
export const canGoInBundle = (item: Item): boolean => item.getAmount() > 0 && fitsInsideContainerItems(item);

/**
 * What one of a stack weighs in a bundle: what a bundle holds and a sixteenth more for a bundle,
 * all of it for a hive with bees in it, and one over its stack size for anything else.
 * @javaSource BundleContents.getWeight
 */
const weightOf = (item: Item): Weight => {
    const held = bundleItemsOf(item);
    if (held !== undefined) return plus(contentWeightOf(held), BUNDLE_IN_BUNDLE);
    const bees = item.rawComponent(BEES);
    if (Array.isArray(bees) && bees.length > 0) return ONE;
    return weight(1n, BigInt(Math.max(1, item.getMaxAmount())));
};

/**
 * What a bundle's stacks weigh together.
 * @javaSource BundleContents.computeContentWeight
 */
const contentWeightOf = (items: readonly Item[]): Weight =>
    items.reduce((total, item) => plus(total, times(weightOf(item), item.getAmount())), ZERO);

/**
 * Whether a stack takes another one into itself rather than standing beside it: it stacks, and
 * is not worn.
 * @javaSource ItemStack.isStackable
 */
const isStackable = (item: Item): boolean =>
    item.getMaxAmount() > 1 && (item.getMaxDurability() <= 0 || item.getDurability() >= item.getMaxDurability());

/** Whether two stacks are the same item with the same components, the count aside. */
const sameTemplate = (a: Item, b: Item): boolean => {
    const left = templateOf(a);
    const right = templateOf(b);
    return (
        left.id === right.id &&
        left.meta === right.meta &&
        sameStackComponents(
            isRecord(left.components) ? left.components : {},
            isRecord(right.components) ? right.components : {}
        )
    );
};

/**
 * A bundle's contents being changed: its stacks, newest first, what they weigh and the stack the
 * player picked. {@link BundleEdit.bundle} writes them back onto a copy of the bundle.
 * @javaSee BundleContents.asMutable
 */
export class BundleEdit {
    private readonly items: Item[];
    private total: Weight;
    private selected: number;

    private constructor(
        private readonly original: Item,
        items: Item[]
    ) {
        this.items = items;
        this.total = contentWeightOf(items);
        this.selected = original.selectedBundleItem;
    }

    /**
     * Starts changing a bundle's contents.
     * @returns The edit, or undefined for an item that is no bundle.
     * @javaSource BundleContents.asMutable
     */
    public static of(bundle: Item): BundleEdit | undefined {
        const items = bundleItemsOf(bundle);
        return items === undefined ? undefined : new BundleEdit(bundle, items);
    }

    /** The stacks the bundle holds now, newest first. */
    public contents(): readonly Item[] {
        return this.items;
    }

    /**
     * How many of a stack fit in what is left of the bundle.
     * @javaSource BundleContents$Mutable.getMaxAmountToAdd
     */
    public roomFor(item: Item): number {
        const each = weightOf(item);
        const left = weight(this.total.denominator - this.total.numerator, this.total.denominator);
        // As vanilla's `Fraction.intValue`, which rounds toward zero.
        const fits = (left.numerator * each.denominator) / (left.denominator * each.numerator);
        return Math.max(0, Number(fits));
    }

    /**
     * Puts as many of a stack in the bundle as fit: onto the stack of the same item it holds, which
     * becomes the newest, or as a new newest stack.
     * @param item - The stack, which is not changed.
     * @returns How many went in.
     * @javaSource BundleContents$Mutable.tryInsert
     */
    public insert(item: Item): number {
        if (!canGoInBundle(item)) return 0;
        const amount = Math.min(item.getAmount(), this.roomFor(item));
        if (amount === 0) return 0;
        this.total = plus(this.total, times(weightOf(item), amount));
        const at = isStackable(item) ? this.items.findIndex((held) => sameTemplate(held, item)) : -1;
        const [held] = at === -1 ? [] : this.items.splice(at, 1);
        this.items.unshift(held === undefined ? item.withCount(amount) : held.withCount(held.getAmount() + amount));
        return amount;
    }

    /**
     * Takes one stack out of the bundle: the one the player picked, or the newest. Clears the pick.
     * @returns The stack, or undefined for an empty bundle.
     * @javaSource BundleContents$Mutable.removeOne
     */
    public removeOne(): Item | undefined {
        if (this.items.length === 0) return undefined;
        const at = this.selected >= 0 && this.selected < this.items.length ? this.selected : 0;
        const [taken] = this.items.splice(at, 1);
        if (taken !== undefined) this.total = plus(this.total, times(weightOf(taken), -taken.getAmount()));
        this.selected = -1;
        return taken;
    }

    /**
     * Takes one count from the stack the player picked, or the newest: the bundle empties one
     * item a tick while it is held. Clears the pick.
     * @returns The one count taken, or undefined for an empty bundle.
     * @javaSource BundleItem.onUseTick
     */
    public takeOne(): Item | undefined {
        if (this.items.length === 0) return undefined;
        const at = this.selected >= 0 && this.selected < this.items.length ? this.selected : 0;
        const stack = this.items[at];
        if (stack === undefined) return undefined;
        let taken: Item;
        if (stack.getAmount() <= 1) {
            const [removed] = this.items.splice(at, 1);
            taken = removed!;
            this.total = plus(this.total, times(weightOf(taken), -1));
        } else {
            taken = stack.withCount(1);
            this.items[at] = stack.withCount(stack.getAmount() - 1);
        }
        this.selected = -1;
        return taken;
    }

    /**
     * A copy of the bundle holding the contents as they now stand, with the pick as it now stands.
     * The copy keeps the bundle's stack network id: it is the stack the client already knows.
     * @javaSource BundleContents$Mutable.toImmutable
     */
    public bundle(): Item {
        const copy = this.original.withComponents({ [BUNDLE_CONTENTS]: this.items.map(templateOf) });
        copy.selectedBundleItem = this.selected;
        copy.stackNetworkId = this.original.stackNetworkId;
        return copy;
    }
}

/**
 * Picks a stack in a bundle, by its place in the contents, as the player does in the bundle's
 * tooltip. Picking the stack already picked, or a place the contents do not reach, such as -1,
 * clears the pick. An item that is no bundle is left alone.
 *
 * The stack changes in place: see {@link Item.selectedBundleItem}.
 * @param item - The bundle.
 * @param index - The place in the contents.
 * @javaSource BundleItem.toggleSelectedItem
 * @javaSource BundleContents$Mutable.toggleSelectedItem
 */
export const toggleSelectedBundleItem = (item: Item, index: number): void => {
    const contents = bundleContentsOf(item);
    if (contents === undefined) return;
    const outside = index < 0 || index >= contents.length;
    item.selectedBundleItem = item.selectedBundleItem === index || outside ? -1 : index;
};

/**
 * The place in a bundle's contents of the stack a right click takes out: the picked one, or the
 * newest when none is picked or the pick no longer falls inside the contents.
 * @param item - The bundle.
 * @returns The place, or undefined for an empty bundle or an item that is no bundle.
 * @javaSee BundleContents$Mutable.removeOne
 */
export const bundleItemToTake = (item: Item): number | undefined => {
    const contents = bundleContentsOf(item);
    if (contents === undefined || contents.length === 0) return undefined;
    const picked = item.selectedBundleItem;
    return picked >= 0 && picked < contents.length ? picked : 0;
};
