/**
 * The crafting remainder of each Java item that has one, read from the pinned server jar.
 *
 * A remainder is code, not data: `Item.Properties.craftRemainder` in `Items.<clinit>`, so no
 * datapack file or Mojang report carries it. Each one is a `getstatic` of the remainder item, the
 * `craftRemainder` call on the item's properties, and then the `putstatic` that stores the item
 * those properties built.
 */
import { decodeInstructions } from '@jsprismarine/java-classfile/instructions';
import { parseJavaClass } from '@jsprismarine/java-classfile/classFile';

/** The class whose static initializer registers every item. */
const ITEMS_CLASS = 'net/minecraft/world/item/Items.class';

/** The owner prefix of a field of {@link ITEMS_CLASS}, as an instruction names it. */
const ITEMS_FIELD = 'net/minecraft/world/item/Items.';

/** The builder call that sets a remainder. */
const CRAFT_REMAINDER = 'net/minecraft/world/item/Item$Properties.craftRemainder';

const GETSTATIC = 0xb2;
const PUTSTATIC = 0xb3;

/** An `Items` field name as the item identifier it registers: `WATER_BUCKET` is `minecraft:water_bucket`. */
const itemOfField = (member: string): string => `minecraft:${member.slice(ITEMS_FIELD.length).toLowerCase()}`;

/**
 * Each item that leaves something behind when a craft or a brew uses it, with what it leaves.
 *
 * @param classes - The server jar's class files by entry name, as `readServerClasses` reads them.
 * @returns The remainder of each Java item that has one, by Java item identifier.
 * @javaSee Item.getCraftingRemainder
 */
export const javaCraftRemainders = (classes: ReadonlyMap<string, Buffer>): ReadonlyMap<string, string> => {
    const bytes = classes.get(ITEMS_CLASS);
    if (bytes === undefined) throw new Error(`the server jar holds no ${ITEMS_CLASS}`);
    const items = parseJavaClass(bytes);
    const init = items.methods.find((method) => method.name === '<clinit>');
    if (init?.code === undefined) throw new Error('Items has no static initializer');

    const remainders = new Map<string, string>();
    let lastItem: string | undefined;
    let pending: string | undefined;
    for (const instruction of decodeInstructions(items, init.code)) {
        const member = instruction.member;
        if (member === undefined) continue;
        if (instruction.opcode === GETSTATIC && member.startsWith(ITEMS_FIELD)) lastItem = itemOfField(member);
        else if (member === CRAFT_REMAINDER) pending = lastItem;
        else if (instruction.opcode === PUTSTATIC && member.startsWith(ITEMS_FIELD)) {
            if (pending !== undefined) remainders.set(itemOfField(member), pending);
            pending = undefined;
        }
    }
    return remainders;
};
