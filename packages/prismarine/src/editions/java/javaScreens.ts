/**
 * The Java screen a block's window opens as: the menu type a client draws, and the title vanilla
 * gives it.
 *
 * The storage screens, the cooking stations, the brewing stand, the crafter, the crafting table,
 * the enchanting table, the anvil, the grindstone, the loom, the beacon, the stonecutter, the
 * smithing table and the cartography table are here, whose window is the block's or the player's
 * slots above the player's own inventory. The lectern opens nothing for a Java client yet
 * ([#4080](https://github.com/JSPrismarine/JSPrismarine/issues/4080)).
 */
import { WindowTypes } from '@jsprismarine/minecraft';

import { CARTOGRAPHY_LAYOUT, SMITHING_LAYOUT, STONECUTTER_LAYOUT } from '../../inventory/workstationWindow';

/** A Java screen: its `minecraft:menu` entry and the translation key of its title. */
export interface JavaScreen {
    readonly menu: string;
    readonly title: string;
    /**
     * How many of the window's slots come before the player's, for a screen whose block stores
     * none of them: a crafting table's result and its 3x3 grid.
     */
    readonly slots?: number;
}

/** The bare name of a namespaced identifier: `minecraft:chest` is `chest`. */
const bareName = (identifier: string): string => identifier.replace(/^[^:]*:/, '');

/** A chest's or a barrel's rows of nine, by the slots its window shows. */
const ROW = 9;

/**
 * The title of each nine-slot-row storage block, as its block entity names itself.
 * @javaSee ChestBlockEntity.getDefaultName
 * @javaSee BarrelBlockEntity.getDefaultName
 */
const STORAGE_TITLES: Readonly<Record<string, string>> = {
    chest: 'container.chest',
    trapped_chest: 'container.chest',
    barrel: 'container.barrel',
    ender_chest: 'container.enderchest'
};

/**
 * The Java screen of a block's window, or undefined for a screen a Java client is not opened yet.
 * @javaSee ChestBlock$2$1.getDisplayName
 * @javaSee ShulkerBoxBlockEntity.getDefaultName
 * @javaSee HopperBlockEntity.getDefaultName
 * @javaSee DispenserBlockEntity.getDefaultName
 * @javaSee DropperBlockEntity.getDefaultName
 * @javaSee CraftingTableBlock.CONTAINER_TITLE
 * @javaSee FurnaceBlockEntity.getDefaultName
 * @javaSee BlastFurnaceBlockEntity.getDefaultName
 * @javaSee SmokerBlockEntity.getDefaultName
 * @javaSee BrewingStandBlockEntity.getDefaultName
 * @javaSee EnchantingTableBlockEntity.DEFAULT_NAME
 * @javaSee AnvilBlock.CONTAINER_TITLE
 * @javaSee GrindstoneBlock.CONTAINER_TITLE
 * @javaSee LoomBlock.CONTAINER_TITLE
 * @javaSee CrafterBlockEntity.DEFAULT_NAME
 * @javaSee BeaconBlockEntity.DEFAULT_NAME
 * @javaSee StonecutterBlock.CONTAINER_TITLE
 * @javaSee SmithingTableBlock.CONTAINER_TITLE
 * @javaSee CartographyTableBlock.CONTAINER_TITLE
 * @param identifier - The block the window is open on.
 * @param screen - The screen the server opened it as.
 * @param slots - How many slots the block shows: 54 for a double chest.
 */
export const javaScreenOf = (identifier: string, screen: WindowTypes, slots: number): JavaScreen | undefined => {
    const name = bareName(identifier);
    switch (screen) {
        case WindowTypes.CONTAINER: {
            if (name.endsWith('shulker_box')) return { menu: 'minecraft:shulker_box', title: 'container.shulkerBox' };
            const title = STORAGE_TITLES[name];
            const rows = slots / ROW;
            if (title === undefined || !Number.isInteger(rows) || rows < 1 || rows > 6) return undefined;
            // Two chests side by side are one window of six rows, under the double chest's title.
            const double = rows === 6 && title === 'container.chest';
            return { menu: `minecraft:generic_9x${rows}`, title: double ? 'container.chestDouble' : title };
        }
        case WindowTypes.WORKBENCH:
            return { menu: 'minecraft:crafting', title: 'container.crafting', slots: 10 };
        case WindowTypes.FURNACE:
            return { menu: 'minecraft:furnace', title: 'container.furnace' };
        case WindowTypes.BLAST_FURNACE:
            return { menu: 'minecraft:blast_furnace', title: 'container.blast_furnace' };
        case WindowTypes.SMOKER:
            return { menu: 'minecraft:smoker', title: 'container.smoker' };
        case WindowTypes.BREWING_STAND:
            return { menu: 'minecraft:brewing_stand', title: 'container.brewing' };
        case WindowTypes.ANVIL:
            return { menu: 'minecraft:anvil', title: 'container.repair', slots: 3 };
        case WindowTypes.GRINDSTONE:
            return { menu: 'minecraft:grindstone', title: 'container.grindstone_title', slots: 3 };
        case WindowTypes.LOOM:
            return { menu: 'minecraft:loom', title: 'container.loom', slots: 4 };
        case WindowTypes.BEACON:
            return { menu: 'minecraft:beacon', title: 'container.beacon', slots: 1 };
        case WindowTypes.ENCHANTMENT:
            return { menu: 'minecraft:enchantment', title: 'container.enchant', slots: 2 };
        case WindowTypes.HOPPER:
            return { menu: 'minecraft:hopper', title: 'container.hopper' };
        case WindowTypes.DISPENSER:
            return { menu: 'minecraft:generic_3x3', title: 'container.dispenser' };
        case WindowTypes.DROPPER:
            return { menu: 'minecraft:generic_3x3', title: 'container.dropper' };
        case WindowTypes.CRAFTER:
            return { menu: 'minecraft:crafter_3x3', title: 'container.crafter' };
        case WindowTypes.STONECUTTER:
            return {
                menu: 'minecraft:stonecutter',
                title: 'container.stonecutter',
                slots: STONECUTTER_LAYOUT.firstOwn
            };
        case WindowTypes.CARTOGRAPHY:
            return {
                menu: 'minecraft:cartography_table',
                title: 'container.cartography_table',
                slots: CARTOGRAPHY_LAYOUT.firstOwn
            };
        case WindowTypes.SMITHING_TABLE:
            return { menu: 'minecraft:smithing', title: 'container.upgrade', slots: SMITHING_LAYOUT.firstOwn };
        default:
            return undefined;
    }
};
