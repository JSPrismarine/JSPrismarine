import type { Item } from './Item';

/**
 * Whether an item may go inside a container item, such as a shulker box or a bundle: everything
 * but a shulker box.
 * @javaSee BlockItem.canFitInsideContainerItems
 */
export const fitsInsideContainerItems = (item: Item): boolean => !item.getName().endsWith('shulker_box');
