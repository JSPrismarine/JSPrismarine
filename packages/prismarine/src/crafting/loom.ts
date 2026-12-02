/**
 * The loom: which patterns it offers, what it makes, and taking it, for both editions.
 *
 * A Java client picks a pattern by its place among the ones the loom offers, which the server
 * keeps on the open window as Java's `LoomMenu` keeps `selectedBannerPatternIndex`; a Bedrock
 * client names the pattern in the request that takes the result. Both end in {@link loomResult}:
 * the banner with one more layer, in the dye's color.
 */
import type { ServerContent } from '../content/ServerContent';
import { bannerLayersOf } from '../item/componentTags';
import type { Item } from '../item/Item';
import type { OpenBlockContainer } from '../player/PlayerSession';

/** The loom's banner slot. */
export const LOOM_BANNER = 0;

/** The loom's dye slot. */
export const LOOM_DYE = 1;

/** The loom's banner pattern item slot. */
export const LOOM_PATTERN = 2;

/**
 * The most layers a banner holds; a banner with this many takes no more at a loom.
 * @javaSee LoomMenu.slotsChanged
 */
export const LOOM_MAX_LAYERS = 6;

/** The component a banner keeps its layers in. */
const BANNER_PATTERNS = 'minecraft:banner_patterns';

/** The component a banner pattern item names the patterns it offers in. */
const PROVIDES_BANNER_PATTERNS = 'minecraft:provides_banner_patterns';

/** What the loom's rules read and write of an open loom: its slots and the pattern picked. */
export type LoomWindow = Pick<OpenBlockContainer, 'inputs' | 'loomSelection'>;

/** No pattern picked. */
const NONE = -1;

/**
 * Whether a stack may go into the loom's banner slot: any banner.
 * @javaSee LoomMenu$3.mayPlace
 */
export const isLoomBanner = (item: Item): boolean => item.hasJavaTag('minecraft:banners');

/**
 * The color a dye paints a layer, or undefined for a stack that is no loom dye.
 * @javaSource LoomMenu.isDyeItem
 */
export const loomDyeColorOf = (item: Item): string | undefined => {
    const color = item.rawComponent('minecraft:dye');
    return item.hasJavaTag('minecraft:loom_dyes') && typeof color === 'string' ? color : undefined;
};

/**
 * Whether a stack may go into the loom's pattern slot: a banner pattern item.
 * @javaSource LoomMenu.isPatternItem
 */
export const isLoomPattern = (item: Item): boolean =>
    item.hasJavaTag('minecraft:loom_patterns') && item.rawComponent(PROVIDES_BANNER_PATTERNS) !== undefined;

/** The patterns a `banner_pattern` holder set names: a `#tag`, one pattern, or a list of them. */
const patternsOf = (content: ServerContent, holders: unknown): readonly string[] => {
    if (Array.isArray(holders)) return holders.filter((entry): entry is string => typeof entry === 'string');
    if (typeof holders !== 'string') return [];
    if (!holders.startsWith('#')) return [holders];
    const tag = holders.slice(1);
    return content.tags.has('banner_pattern', tag) ? content.tags.members('banner_pattern', tag) : [];
};

/**
 * The patterns the loom offers, in the order it lists them: those of the banner pattern item in its
 * slot, or with none there, every pattern that needs no item.
 * @param content - The server's content, whose `banner_pattern` tags list the patterns.
 * @param patternItem - The banner pattern item in the loom, or null.
 * @javaSee LoomMenu.getSelectablePatterns(Lnet/minecraft/world/item/ItemStack;)Ljava/util/List;
 */
export const loomPatterns = (content: ServerContent, patternItem: Item | null): readonly string[] =>
    patternItem === null
        ? patternsOf(content, '#minecraft:no_item_required')
        : patternsOf(content, patternItem.rawComponent(PROVIDES_BANNER_PATTERNS));

/**
 * The banner the loom makes of its slots with one pattern: one of the banner, with the pattern
 * added on top in the dye's color.
 * @param inputs - The loom's slots: the banner, the dye and the pattern item.
 * @param pattern - The Java pattern to add.
 * @returns Undefined when the banner or the dye is missing, or the banner holds as many layers as it can.
 * @javaSee LoomMenu.setupResultSlot
 */
export const loomResult = (inputs: readonly (Item | null)[], pattern: string): Item | undefined => {
    const banner = inputs[LOOM_BANNER] ?? null;
    const dye = inputs[LOOM_DYE] ?? null;
    if (banner === null || dye === null || !isLoomBanner(banner)) return undefined;
    const color = loomDyeColorOf(dye);
    if (color === undefined) return undefined;
    const raw = banner.rawComponent(BANNER_PATTERNS);
    if (bannerLayersOf(raw).length >= LOOM_MAX_LAYERS) return undefined;
    // The layers as the banner keeps them, an inline pattern of a datapack's own included.
    const layers = Array.isArray(raw) ? raw : [];
    return banner.withCount(1).withComponents({ [BANNER_PATTERNS]: [...layers, { pattern, color }] });
};

/**
 * The banner the loom makes of its slots with a pattern the client names, for a client that names
 * the pattern rather than picking one: only a pattern the loom offers for the item in its slot.
 * @param inputs - The loom's slots: the banner, the dye and the pattern item.
 * @param content - The server's content.
 * @param pattern - The Java pattern the client named.
 * @returns Undefined when the loom does not offer the pattern or makes nothing of its slots.
 */
export const loomResultNamed = (
    inputs: readonly (Item | null)[],
    content: ServerContent,
    pattern: string
): Item | undefined =>
    loomPatterns(content, inputs[LOOM_PATTERN] ?? null).includes(pattern) ? loomResult(inputs, pattern) : undefined;

/**
 * Works out which patterns the loom offers and which stays picked, after its slots changed: a
 * single offer is picked at once, and a picked pattern the loom still offers stays picked. A banner
 * with as many layers as it holds has nothing picked.
 * @param open - The open loom, whose window keeps the slots and the pick.
 * @param content - The server's content.
 * @javaSource LoomMenu.slotsChanged
 */
export const refreshLoom = (open: LoomWindow, content: ServerContent): void => {
    const banner = open.inputs[LOOM_BANNER] ?? null;
    const dye = open.inputs[LOOM_DYE] ?? null;
    if (banner === null || dye === null) {
        open.loomSelection = { patterns: [], selected: NONE };
        return;
    }
    const before = open.loomSelection;
    const patterns = loomPatterns(content, open.inputs[LOOM_PATTERN] ?? null);
    const kept = before === undefined ? undefined : before.patterns[before.selected];
    const selected = patterns.length === 1 ? 0 : kept === undefined ? NONE : patterns.indexOf(kept);
    const full = bannerLayersOf(banner.rawComponent(BANNER_PATTERNS)).length >= LOOM_MAX_LAYERS;
    open.loomSelection = { patterns, selected: selected !== NONE && full ? NONE : selected };
};

/**
 * Picks one of the patterns the loom offers, by its place among them.
 * @returns Whether the loom took the pick.
 * @javaSource LoomMenu.clickMenuButton
 */
export const pickLoomPattern = (open: LoomWindow, button: number): boolean => {
    const selection = open.loomSelection;
    if (selection === undefined || !Number.isInteger(button) || button < 0 || button >= selection.patterns.length)
        return false;
    selection.selected = button;
    return true;
};

/**
 * What the loom's result slot holds now: its slots with the picked pattern.
 * @param open - The open loom.
 */
export const loomPreview = (open: LoomWindow): Item | undefined => {
    const selection = open.loomSelection;
    const pattern = selection?.patterns[selection.selected];
    return pattern === undefined ? undefined : loomResult(open.inputs, pattern);
};

/** Takes one banner and one dye out of the loom's slots, which every result spends; the pattern item stays. */
export const spendLoomInputs = (open: LoomWindow): void => {
    for (const slot of [LOOM_BANNER, LOOM_DYE]) {
        const held = open.inputs[slot] ?? null;
        if (held === null) continue;
        open.inputs[slot] = held.getAmount() > 1 ? held.withCount(held.getAmount() - 1) : null;
    }
};

/**
 * Takes the loom's result: spends a banner and a dye, and clears the pick when either runs out.
 * @param open - The open loom.
 * @param content - The server's content.
 * @returns The banner made, or undefined when the result slot is empty.
 * @javaSee LoomMenu$6.onTake
 */
export const takeLoomResult = (open: LoomWindow, content: ServerContent): Item | undefined => {
    const made = loomPreview(open);
    if (made === undefined) return undefined;
    spendLoomInputs(open);
    // A banner or dye run out leaves nothing picked, which the refresh works out from the slots.
    refreshLoom(open, content);
    return made;
};
