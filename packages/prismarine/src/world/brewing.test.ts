import { vanillaItemDefinitions } from '@jsprismarine/items';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { createRecipeBook } from '@jsprismarine/recipes';
import type { BrewingRecipe, Ingredient } from '@jsprismarine/recipes';
import { describe, expect, it } from 'vitest';

import { BrewingStand } from '../blockentity/BlockEntities';
import { BlockEntityRegistry } from '../blockentity/BlockEntityRegistry';
import { applyBlockEntityRecord, blockEntityRecord } from '../blockentity/contentRecord';
import { buildServerContent } from '../content/ServerContent';
import type { ServerContent } from '../content/ServerContent';
import { fixtureContentOptions } from '../content/testing';
import { potionDataOf } from '../crafting/potionStacks';
import { isRecord } from '../utils/isRecord';
import {
    BREW_TICKS,
    BREWING_DATA_BREW_TIME,
    BREWING_DATA_FUEL_AMOUNT,
    BREWING_DATA_FUEL_TOTAL,
    brewingScreenData,
    isBrewingFuelItem,
    isBrewingReagent,
    isPotionInput,
    tickBrewingStand
} from './brewing';

const ITEM_IDS = new Set([
    'minecraft:potion',
    'minecraft:lingering_potion',
    'minecraft:nether_wart',
    'minecraft:blaze_powder',
    'minecraft:dragon_breath',
    'minecraft:glass_bottle',
    'minecraft:coal'
]);

const potionIngredient = (item: string, potion: string): Ingredient => ({
    items: [item],
    tags: [],
    components: [{ component: 'minecraft:potion_contents', value: { potions: potion }, potions: [potion] }]
});

const plain = (item: string): Ingredient => ({ items: [item], tags: [], components: [] });

const brewing = (id: string, input: Ingredient, reagent: string, output: string, potion: string): BrewingRecipe => ({
    id,
    type: 'minecraft:brewing',
    station: 'brewing',
    input,
    reagent: plain(reagent),
    output: { id: output, count: 1, components: { 'minecraft:potion_contents': { potion } } }
});

/** Java's water bottle and nether wart, and a lingering brew whose dragon's breath leaves a bottle. */
const AWKWARD = brewing(
    'fixture:awkward',
    potionIngredient('minecraft:potion', 'minecraft:water'),
    'minecraft:nether_wart',
    'minecraft:potion',
    'minecraft:awkward'
);
const LINGERING = brewing(
    'fixture:lingering',
    potionIngredient('minecraft:potion', 'minecraft:awkward'),
    'minecraft:dragon_breath',
    'minecraft:lingering_potion',
    'minecraft:awkward'
);

const baseContent = buildServerContent(
    fixtureContentOptions({
        itemDefinitions: vanillaItemDefinitions().filter(({ identifier }) => ITEM_IDS.has(identifier))
    })
);
const content: ServerContent = {
    ...baseContent,
    recipes: createRecipeBook([AWKWARD, LINGERING], {
        remainderOf: (id) => (id === 'minecraft:dragon_breath' ? 'minecraft:glass_bottle' : undefined)
    })
};

const potionData = (item: string, potion: string): number => {
    const data = potionDataOf(item, potion);
    if (data === undefined) throw new Error(`no data value for ${potion}`);
    return data;
};
const WATER = potionData('minecraft:potion', 'minecraft:water');
const AWKWARD_DATA = potionData('minecraft:potion', 'minecraft:awkward');

const item = (identifier: string, slot: number, count = 1, meta = 0): NBTTagCompound => {
    const stack = new NBTTagCompound('');
    stack.addValue('Name', new Types.StringVal(identifier));
    stack.addValue('Count', new Types.ByteVal(count));
    stack.addValue('Damage', new Types.ShortVal(meta));
    stack.addValue('Slot', new Types.ByteVal(slot));
    return stack;
};

const standOf = (items: readonly NBTTagCompound[], timers: { brew?: number; fuel?: number } = {}): BrewingStand => {
    const tags = new NBTTagCompound('');
    tags.addValue('id', new Types.StringVal('BrewingStand'));
    tags.addValue('x', new Types.NumberVal(8));
    tags.addValue('y', new Types.NumberVal(64));
    tags.addValue('z', new Types.NumberVal(8));
    tags.addValue('CookTime', new Types.ShortVal(timers.brew ?? 0));
    tags.addValue('FuelAmount', new Types.ShortVal(timers.fuel ?? 0));
    if (items.length > 0) tags.addValue('Items', new Set(items));
    const stand = BlockEntityRegistry.fromNBT(tags);
    if (!(stand instanceof BrewingStand)) throw new Error('fixture did not load as a brewing stand');
    return stand;
};

/** Ticks a stand until the brew finishes or the limit runs out, returning the last tick. */
const tickUntilBrewed = (stand: BrewingStand, limit = BREW_TICKS + 5) => {
    let current = stand;
    for (let tick = 0; tick < limit; tick++) {
        const ticked = tickBrewingStand(content, current);
        if (ticked === undefined) return { ticked, ticks: tick, stand: current };
        const next = BlockEntityRegistry.fromNBT(ticked.tags);
        if (!(next instanceof BrewingStand)) throw new Error('the tick did not keep a brewing stand');
        current = next;
        if (ticked.brewed) return { ticked, ticks: tick + 1, stand: current };
    }
    return { ticked: undefined, ticks: limit, stand: current };
};

describe('tickBrewingStand', () => {
    it('does nothing with no ingredient and no fuel to burn', () => {
        expect(tickBrewingStand(content, standOf([]))).toBeUndefined();
        expect(tickBrewingStand(content, standOf([item('minecraft:potion', 0, 1, WATER)]))).toBeUndefined();
        expect(tickBrewingStand(content, standOf([item('minecraft:blaze_powder', 4)], { fuel: 3 }))).toBeUndefined();
    });

    it('burns a blaze powder for 20 brews as soon as the stand has no fuel, brewing or not', () => {
        const ticked = tickBrewingStand(content, standOf([item('minecraft:blaze_powder', 4, 2)]));

        expect(ticked?.changedSlots).toEqual([4]);
        expect(blockEntityRecord(ticked!.tags).items?.[4]).toMatchObject({
            identifier: 'minecraft:blaze_powder',
            count: 1
        });
        expect(brewingScreenData(ticked!.tags)).toEqual(
            new Map([
                [BREWING_DATA_BREW_TIME, 0],
                [BREWING_DATA_FUEL_AMOUNT, 20],
                [BREWING_DATA_FUEL_TOTAL, 20]
            ])
        );
    });

    it('turns a water bottle awkward with nether wart after 400 ticks, using one fuel and one wart', () => {
        const stand = standOf([
            item('minecraft:potion', 0, 1, WATER),
            item('minecraft:potion', 2, 1, WATER),
            item('minecraft:nether_wart', 3, 2),
            item('minecraft:blaze_powder', 4)
        ]);

        const { ticked, ticks } = tickUntilBrewed(stand);

        // The first tick burns the powder and starts the brew; the next 400 count it down.
        expect(ticks).toBe(BREW_TICKS + 1);
        expect(ticked?.brewed).toBe(true);
        expect(ticked?.changedSlots).toEqual([0, 2, 3]);
        const items = blockEntityRecord(ticked!.tags).items ?? [];
        expect(items[0]).toMatchObject({ identifier: 'minecraft:potion', meta: AWKWARD_DATA });
        expect(items[1]).toBeUndefined();
        expect(items[2]).toMatchObject({ identifier: 'minecraft:potion', meta: AWKWARD_DATA });
        expect(items[3]).toMatchObject({ identifier: 'minecraft:nether_wart', count: 1 });
        expect(items[4]).toBeUndefined();
        expect(ticked?.tags.getShort('FuelAmount', -1)).toBe(19);
        expect(ticked?.bottles).toEqual({
            brewing_stand_slot_a_bit: true,
            brewing_stand_slot_b_bit: false,
            brewing_stand_slot_c_bit: true
        });
    });

    it('stops the brew when the ingredient leaves its slot', () => {
        const stand = standOf([item('minecraft:potion', 0, 1, WATER), item('minecraft:dragon_breath', 3)], {
            brew: 200,
            fuel: 5
        });

        const ticked = tickBrewingStand(content, stand);

        // Dragon's breath brews nothing from water, so the brew under way stops.
        expect(ticked?.tags.getShort('CookTime', -1)).toBe(0);
        expect(ticked?.brewed).toBe(false);
    });

    it('stops a brew whose ingredient was swapped for another that also brews', () => {
        const started = tickBrewingStand(
            content,
            standOf([item('minecraft:potion', 0, 1, AWKWARD_DATA), item('minecraft:dragon_breath', 3)], { fuel: 5 })
        );
        expect(started?.tags.getShort('CookTime', -1)).toBe(BREW_TICKS);

        // A water bottle and nether wart in place of dragon's breath, which also brew.
        const tags = started!.tags;
        applyBlockEntityRecord(tags, {
            ...blockEntityRecord(tags),
            items: [
                { identifier: 'minecraft:potion', count: 1, meta: WATER },
                undefined,
                undefined,
                { identifier: 'minecraft:nether_wart', count: 1 },
                undefined
            ]
        });
        const swapped = tickBrewingStand(content, BlockEntityRegistry.fromNBT(tags));

        expect(swapped?.tags.getShort('CookTime', -1)).toBe(0);
        expect(swapped?.brewed).toBe(false);
    });

    it('waits without fuel and spends none when nothing brews', () => {
        const noFuel = tickBrewingStand(
            content,
            standOf([item('minecraft:potion', 0, 1, WATER), item('minecraft:nether_wart', 3)])
        );
        expect(noFuel?.tags.getShort('CookTime', -1)).toBe(0);

        const nothingBrews = tickBrewingStand(content, standOf([item('minecraft:nether_wart', 3)], { fuel: 5 }));
        expect(nothingBrews?.tags.getShort('CookTime', -1)).toBe(0);
        expect(nothingBrews?.tags.getShort('FuelAmount', -1)).toBe(5);
    });

    it("leaves the ingredient's remainder in its slot when the ingredient runs out", () => {
        const stand = standOf([item('minecraft:potion', 1, 1, AWKWARD_DATA), item('minecraft:dragon_breath', 3)], {
            brew: 1,
            fuel: 5
        });

        const ticked = tickBrewingStand(content, stand);

        expect(ticked?.brewed).toBe(true);
        const items = blockEntityRecord(ticked!.tags).items ?? [];
        expect(items[1]).toMatchObject({
            identifier: 'minecraft:lingering_potion',
            meta: potionData('minecraft:lingering_potion', 'minecraft:awkward')
        });
        expect(items[3]).toMatchObject({ identifier: 'minecraft:glass_bottle', count: 1 });
        expect(ticked?.drops).toEqual([]);
    });

    it('drops the remainder beside the stand while ingredient is left', () => {
        const stand = standOf([item('minecraft:potion', 1, 1, AWKWARD_DATA), item('minecraft:dragon_breath', 3, 2)], {
            brew: 1,
            fuel: 5
        });

        const ticked = tickBrewingStand(content, stand);

        expect(blockEntityRecord(ticked!.tags).items?.[3]).toMatchObject({
            identifier: 'minecraft:dragon_breath',
            count: 1
        });
        expect(ticked?.drops).toEqual([expect.objectContaining({ identifier: 'minecraft:glass_bottle', count: 1 })]);
    });
});

describe('tickBrewingStand, against what a pack or a world may hold', () => {
    it("clamps a fuel's uses to what the stand's short tags hold", () => {
        // A blaze powder worth more brews than a signed short holds.
        const strong = buildServerContent(
            fixtureContentOptions({
                itemDefinitions: vanillaItemDefinitions()
                    .filter(({ identifier }) => ITEM_IDS.has(identifier))
                    .map((definition) =>
                        definition.identifier !== 'minecraft:blaze_powder' ||
                        !isRecord(definition.data) ||
                        !isRecord(definition.data['components'])
                            ? definition
                            : {
                                  ...definition,
                                  data: {
                                      ...definition.data,
                                      components: {
                                          ...definition.data['components'],
                                          'minecraft:brewing_fuel': { uses: 40_000 }
                                      }
                                  }
                              }
                    )
            })
        );
        const ticked = tickBrewingStand(
            { ...strong, recipes: content.recipes },
            standOf([item('minecraft:blaze_powder', 4)])
        );

        expect([ticked?.tags.getShort('FuelAmount', 0), ticked?.tags.getShort('FuelTotal', 0)]).toEqual([
            32_767, 32_767
        ]);
    });

    it('keeps the compound of a stack the tick did not change, tags the item model does not read included', () => {
        const bottle = item('minecraft:potion', 0, 1, WATER);
        bottle.addValue('Imported', new Types.StringVal('kept'));

        const ticked = tickBrewingStand(content, standOf([bottle, item('minecraft:blaze_powder', 4)]));

        const kept = [...(ticked?.tags.getList('Items', false) ?? [])].find((stack) => stack.getByte('Slot', -1) === 0);
        expect([ticked?.changedSlots, kept?.getString('Imported', '')]).toEqual([[4], 'kept']);
    });

    it("keeps the components a brew's result declares besides the potion it holds", () => {
        const named: BrewingRecipe = {
            ...AWKWARD,
            output: {
                ...AWKWARD.output,
                components: { ...AWKWARD.output.components, 'minecraft:custom_name': 'Fancy' }
            }
        };
        const brewer: ServerContent = { ...content, recipes: createRecipeBook([named]) };
        let stand = standOf([
            item('minecraft:potion', 0, 1, WATER),
            item('minecraft:nether_wart', 3),
            item('minecraft:blaze_powder', 4)
        ]);
        let brewed: ReturnType<typeof tickBrewingStand>;
        for (let tick = 0; tick < BREW_TICKS + 5 && brewed?.brewed !== true; tick++) {
            brewed = tickBrewingStand(brewer, stand);
            const next = brewed === undefined ? undefined : BlockEntityRegistry.fromNBT(brewed.tags);
            if (!(next instanceof BrewingStand)) break;
            stand = next;
        }

        const result = blockEntityRecord(brewed!.tags).items?.[0];
        expect([result?.meta, result?.customName]).toEqual([AWKWARD_DATA, 'Fancy']);
    });
});

describe('the brewing stand slot rules', () => {
    it('takes a brewing input in a bottle slot, a reagent as the ingredient and blaze powder as fuel', () => {
        expect(isPotionInput(content, { identifier: 'minecraft:potion', meta: WATER })).toBe(true);
        expect(isPotionInput(content, { identifier: 'minecraft:nether_wart', meta: 0 })).toBe(false);
        expect(isBrewingReagent(content, { identifier: 'minecraft:nether_wart', meta: 0 })).toBe(true);
        expect(isBrewingReagent(content, { identifier: 'minecraft:coal', meta: 0 })).toBe(false);
        expect(isBrewingFuelItem(content, 'minecraft:blaze_powder')).toBe(true);
        expect(isBrewingFuelItem(content, 'minecraft:coal')).toBe(false);
    });
});
