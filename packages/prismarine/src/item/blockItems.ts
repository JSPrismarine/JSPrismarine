/**
 * Which item a block and its item name each other by: the block an item places, and the item a
 * player picking the block takes. Java keeps both links in code rather than in a data file, so
 * the ones that differ from the shared name are written down here, Java name to Java name. The
 * Bedrock spelling stays `@jsprismarine/mapping`'s business.
 */
import type { BlockStateValue } from '@jsprismarine/mapping';
import { bedrockBlockStateToJava, javaItemToBedrock } from '@jsprismarine/mapping';

import type { ServerContent } from '../content/ServerContent';
import { itemOfDrop } from '../inventory/persistence';
import type { Item } from './Item';

/**
 * Items whose placed block has a different identifier, Java name to Java name. Each is an
 * `ItemNameBlockItem` or a `BlockItem` registered under another name in Java's `Items`.
 */
export const ITEM_PLACE_TARGETS: ReadonlyMap<string, string> = new Map([
    ['minecraft:redstone', 'minecraft:redstone_wire'],
    ['minecraft:wheat_seeds', 'minecraft:wheat'],
    ['minecraft:beetroot_seeds', 'minecraft:beetroots'],
    ['minecraft:melon_seeds', 'minecraft:melon_stem'],
    ['minecraft:pumpkin_seeds', 'minecraft:pumpkin_stem'],
    ['minecraft:torchflower_seeds', 'minecraft:torchflower_crop'],
    ['minecraft:pitcher_pod', 'minecraft:pitcher_crop'],
    ['minecraft:carrot', 'minecraft:carrots'],
    ['minecraft:potato', 'minecraft:potatoes'],
    ['minecraft:cocoa_beans', 'minecraft:cocoa'],
    ['minecraft:sweet_berries', 'minecraft:sweet_berry_bush'],
    ['minecraft:glow_berries', 'minecraft:cave_vines'],
    ['minecraft:string', 'minecraft:tripwire']
]);

/**
 * Blocks a pick gives another block's item for, Java name to Java name, beyond the ones
 * {@link ITEM_PLACE_TARGETS} places: the part of a plant that grows out of the part an item
 * places, a pot's azalea, a filled cauldron, which Java registers under the cauldron item, and
 * powder snow, whose item is its bucket. A candle on a cake is picked as the cake.
 * @javaSee AttachedStemBlock.getCloneItemStack
 * @javaSee CandleCakeBlock.getCloneItemStack
 * @javaSee CaveVinesPlantBlock.getCloneItemStack
 * @javaSee TallSeagrassBlock.getCloneItemStack
 * @javaSee BigDripleafStemBlock.getCloneItemStack
 * @javaSee BambooSaplingBlock.getCloneItemStack
 */
const PICKED_ITEMS: ReadonlyMap<string, string> = new Map([
    ...Array.from(ITEM_PLACE_TARGETS, ([item, block]) => [block, item] as const),
    ['minecraft:attached_melon_stem', 'minecraft:melon_seeds'],
    ['minecraft:attached_pumpkin_stem', 'minecraft:pumpkin_seeds'],
    ['minecraft:cave_vines_plant', 'minecraft:glow_berries'],
    ['minecraft:tall_seagrass', 'minecraft:seagrass'],
    ['minecraft:big_dripleaf_stem', 'minecraft:big_dripleaf'],
    ['minecraft:bamboo_sapling', 'minecraft:bamboo'],
    ['minecraft:potted_azalea_bush', 'minecraft:azalea'],
    ['minecraft:potted_flowering_azalea_bush', 'minecraft:flowering_azalea'],
    ['minecraft:water_cauldron', 'minecraft:cauldron'],
    ['minecraft:lava_cauldron', 'minecraft:cauldron'],
    ['minecraft:powder_snow_cauldron', 'minecraft:cauldron'],
    ['minecraft:powder_snow', 'minecraft:powder_snow_bucket']
]);

/** Whether a Java block is a candle on a cake, which is picked as the cake. */
const isCandleCake = (name: string): boolean => name.endsWith('candle_cake');

/** Whether a Java identifier names an item. */
const isJavaItem = (name: string): boolean => javaItemToBedrock(name).kind !== 'unknown';

/**
 * The Java item a pick of a Java block gives, or undefined for a block with no item, such as
 * air, fire or water.
 *
 * Most blocks are their own item. A torch, a sign, a banner, a head or a coral fan on a wall is
 * the standing one's item, which Java registers for both blocks; a potted plant is the plant;
 * a vine's body is its head; a piston's head is the piston it belongs to.
 * @param name - The Java block's identifier.
 * @param properties - Its state's properties, which a piston head's `type` is read from.
 * @javaSee BlockBehaviour.getCloneItemStack
 * @javaSee FlowerPotBlock.getCloneItemStack
 * @javaSee GrowingPlantBodyBlock.getCloneItemStack
 * @javaSee PistonHeadBlock.getCloneItemStack
 */
export const javaPickedItemOf = (
    name: string,
    properties: Readonly<Record<string, string>> = {}
): string | undefined => {
    const named = PICKED_ITEMS.get(name);
    if (named !== undefined) return named;
    if (isCandleCake(name)) return 'minecraft:cake';
    if (name === 'minecraft:piston_head') {
        return properties.type === 'sticky' ? 'minecraft:sticky_piston' : 'minecraft:piston';
    }
    const candidates = [
        name.replace('minecraft:potted_', 'minecraft:'),
        name,
        name.replace('wall_', ''),
        name.replace(/_plant$/, '')
    ];
    // The empty pot is `flower_pot`, which is its own item, so only a potted plant drops its pot.
    return candidates.find((candidate) => candidate !== 'minecraft:air' && isJavaItem(candidate));
};

/**
 * The stack a player picking a block takes: one of the block's item, or undefined for a block
 * with no item.
 * @param content - The server's content, which the stack is built over.
 * @param block - The block as the world holds it, under its Bedrock name and states.
 * @param block.name - The block's Bedrock identifier.
 * @param block.states - The block's Bedrock state values.
 */
export const pickedItemOf = (
    content: ServerContent,
    block: { readonly name: string; readonly states?: Readonly<Record<string, BlockStateValue>> }
): Item | undefined => {
    const java = bedrockBlockStateToJava(block.name, block.states);
    if (java.kind !== 'mapped') return undefined;
    const itemName = javaPickedItemOf(java.java.name, java.java.properties);
    if (itemName === undefined) return undefined;
    const mapped = javaItemToBedrock(itemName);
    if (mapped.kind === 'unknown') return undefined;
    const data = mapped.bedrock.data;
    return (
        itemOfDrop(
            { identifier: mapped.bedrock.identifier, count: 1, ...(data === undefined ? {} : { meta: data }) },
            content
        ) ?? undefined
    );
};
