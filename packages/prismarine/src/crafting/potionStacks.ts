/**
 * The bridge between a Bedrock potion stack and the Java potion a recipe names.
 *
 * Bedrock tells its potions apart by the stack's data value, Java by the `minecraft:potion_contents`
 * component. The pinned Bedrock Dedicated Server's Script API reports which data value of each
 * potion item holds which potion (`scriptPotionData`), and `@jsprismarine/mapping` names the Java
 * potion each Bedrock one is.
 */
import { scriptPotionData } from '@jsprismarine/bedrock-data/script-catalog';
import { bedrockIdentifierToJava, javaIdentifierToBedrock } from '@jsprismarine/mapping';

/** Bedrock potion by `item data`, and data value by `item potion`, for every row BDS reported. */
const potionByData = new Map<string, string>();
const dataByPotion = new Map<string, number>();
for (const row of scriptPotionData) {
    if (row.effect === null) continue;
    potionByData.set(`${row.item} ${row.data}`, row.effect);
    dataByPotion.set(`${row.item} ${row.effect}`, row.data);
}

/**
 * The Java potion a Bedrock stack holds, such as `minecraft:awkward` for `minecraft:potion` of
 * data 4.
 *
 * @param identifier - The stack's Bedrock item identifier.
 * @param meta - The stack's data value.
 * @returns The Java potion, or undefined for an item that holds none or a potion Java lacks.
 */
export const javaPotionOf = (identifier: string, meta: number): string | undefined => {
    const bedrock = potionByData.get(`${identifier} ${meta}`);
    return bedrock === undefined ? undefined : bedrockIdentifierToJava('potion', bedrock);
};

/**
 * The data value a Bedrock potion item holds a Java potion at.
 *
 * @param identifier - The Bedrock potion item: a potion, a splash potion or a lingering potion.
 * @param potion - The Java potion, such as `minecraft:long_night_vision`.
 * @returns The data value, or undefined for a potion Bedrock has no data value for in that item.
 */
export const potionDataOf = (identifier: string, potion: string): number | undefined => {
    const mapped = javaIdentifierToBedrock('potion', potion);
    if (mapped.kind === 'loss' || mapped.kind === 'unknown') return undefined;
    return dataByPotion.get(`${identifier} ${mapped.bedrock}`);
};
