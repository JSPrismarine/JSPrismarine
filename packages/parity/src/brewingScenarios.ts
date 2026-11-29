/**
 * The `brewing` mechanic of the `gameplay.mechanics` family: what a brewing stand brews, and how
 * it spends its fuel, against Java's brewing recipes and `BrewingStandBlockEntity`.
 */
import { javaItemToBedrock } from '@jsprismarine/mapping';
import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { BrewingStand } from '@jsprismarine/prismarine/blockentity/BlockEntities';
import { blockEntityRecord } from '@jsprismarine/prismarine/blockentity/contentRecord';
import { potionDataOf } from '@jsprismarine/prismarine/crafting/potionStacks';
import { tickBrewingStand } from '@jsprismarine/prismarine/world/brewing';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { gameplayId } from './javaGameplay.ts';
import { serverContent } from './serverStack.ts';

/** One gameplay identifier a scenario compares, such as `mechanic/brewing`. */
interface BrewingSubject {
    readonly id: string;
}

/** What the remainder scenario shows while the last dragon's breath leaves its slot empty. */
const MISSING_BOTTLE = 'the ingredient slot holds nothing, Java a glass bottle';

const MECHANIC: BrewingSubject = { id: gameplayId('mechanic', 'brewing') };

/**
 * The ticks Java's brew takes at the vanilla fuels' speed, its `400.0F / speedMultiplier`.
 * @javaSee BrewingStandBlockEntity.serverTick
 */
const JAVA_BREW_TICKS = 400;

/** A Bedrock stack's NBT in a stand's slot. */
const slotted = (identifier: string, slot: number, meta = 0): NBTTagCompound => {
    const stack = new NBTTagCompound('');
    stack.addValue('Name', new Types.StringVal(identifier));
    stack.addValue('Count', new Types.ByteVal(1));
    stack.addValue('Damage', new Types.ShortVal(meta));
    stack.addValue('Slot', new Types.ByteVal(slot));
    return stack;
};

/** A stand holding these stacks, with its timers. */
const standOf = (items: readonly NBTTagCompound[], brewTime: number, fuel: number): BrewingStand => {
    const tags = new NBTTagCompound('');
    tags.addValue('id', new Types.StringVal('BrewingStand'));
    tags.addValue('x', new Types.NumberVal(0));
    tags.addValue('y', new Types.NumberVal(64));
    tags.addValue('z', new Types.NumberVal(0));
    tags.addValue('CookTime', new Types.ShortVal(brewTime));
    tags.addValue('FuelAmount', new Types.ShortVal(fuel));
    tags.addValue('Items', new Set(items));
    return BrewingStand.fromNBT(tags);
};

/** The potion a recipe's output component names. */
const potionOf = (components: Readonly<Record<string, unknown>> | undefined): string | undefined => {
    const contents = components?.['minecraft:potion_contents'];
    if (typeof contents === 'string') return contents;
    return typeof contents === 'object' &&
        contents !== null &&
        'potion' in contents &&
        typeof contents.potion === 'string'
        ? contents.potion
        : undefined;
};

/** The scenarios that compare a brewing stand with Java's, one row each. */
export const brewingScenarios: readonly BehaviorScenario<BrewingSubject>[] = [
    {
        name: 'brewing-every-recipe',
        java: "On the last tick of a brew, each bottle a brewing recipe takes with the ingredient above it turns into that recipe's result.",
        reference: 'Java BrewingStandBlockEntity.doBrew and data/minecraft/recipe',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const content = serverContent();
            const recipes = content.recipes
                .byStation('brewing')
                .flatMap((recipe) => (recipe.type === 'minecraft:brewing' ? [recipe] : []));
            if (recipes.length === 0) return 'the server loaded no brewing recipe';
            const wrong: string[] = [];
            for (const recipe of recipes) {
                const reagent = recipe.reagent.items[0];
                const output = recipe.output.id === undefined ? undefined : javaItemToBedrock(recipe.output.id);
                const outputPotion = potionOf(recipe.output.components);
                const mappedReagent = reagent === undefined ? undefined : javaItemToBedrock(reagent);
                if (output?.kind !== 'mapped' || mappedReagent?.kind !== 'mapped' || outputPotion === undefined) {
                    wrong.push(`${recipe.id} brews no Bedrock potion`);
                    continue;
                }
                const wantMeta = potionDataOf(output.bedrock.identifier, outputPotion);
                for (const item of recipe.input.items) {
                    const input = javaItemToBedrock(item);
                    if (input.kind !== 'mapped') continue;
                    for (const potion of recipe.input.components.flatMap((predicate) => predicate.potions ?? [])) {
                        const meta = potionDataOf(input.bedrock.identifier, potion);
                        if (meta === undefined || wantMeta === undefined) {
                            wrong.push(`${recipe.id}: Bedrock holds no ${meta === undefined ? potion : outputPotion}`);
                            continue;
                        }
                        const stand = standOf(
                            [
                                slotted(input.bedrock.identifier, 0, meta),
                                slotted(mappedReagent.bedrock.identifier, 3, mappedReagent.bedrock.data ?? 0)
                            ],
                            1,
                            5
                        );
                        const ticked = tickBrewingStand(content, stand);
                        const brewed = ticked === undefined ? undefined : blockEntityRecord(ticked.tags).items?.[0];
                        if (brewed?.identifier !== output.bedrock.identifier || (brewed.meta ?? 0) !== wantMeta)
                            wrong.push(`${recipe.id} from ${potion}`);
                    }
                }
            }
            return wrong.length === 0
                ? undefined
                : `the stand brews ${wrong.slice(0, 5).join(', ')}${wrong.length > 5 ? ` and ${wrong.length - 5} more` : ''} wrong`;
        }
    },
    {
        name: 'brewing-fuel-and-time',
        java: 'A blaze powder burns for 20 brews as soon as the stand has no fuel, and a brew spends one and takes 400 ticks.',
        reference: 'Java BrewingStandBlockEntity.serverTick and minecraft:brewing_fuel',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const content = serverContent();
            let stand = standOf(
                [
                    slotted('minecraft:potion', 0, potionDataOf('minecraft:potion', 'minecraft:water')),
                    slotted('minecraft:nether_wart', 3),
                    slotted('minecraft:blaze_powder', 4)
                ],
                0,
                0
            );
            let ticks = 0;
            let fuelAfterStart: number | undefined;
            while (ticks <= JAVA_BREW_TICKS + 5) {
                const ticked = tickBrewingStand(content, stand);
                if (ticked === undefined) return `the stand stopped ${ticks} ticks in`;
                ticks++;
                fuelAfterStart ??= ticked.tags.getShort('FuelAmount', 0);
                stand = BrewingStand.fromNBT(ticked.tags);
                if (ticked.brewed) break;
            }
            if (fuelAfterStart !== 19) return `a brew left ${fuelAfterStart} brews of a blaze powder's fuel, Java 19`;
            // The first tick burns the powder and starts the brew, and the next 400 count it down.
            return ticks === JAVA_BREW_TICKS + 1
                ? undefined
                : `a brew finished after ${ticks} ticks, Java ${JAVA_BREW_TICKS + 1}`;
        }
    },
    {
        name: 'brewing-ingredient-remainder',
        java: "A brew that uses up the last of an ingredient with a crafting remainder leaves the remainder in the ingredient slot: dragon's breath leaves a glass bottle.",
        reference: 'Java BrewingStandBlockEntity.doBrew and Item.getCraftingRemainder',
        subjects: () => [MECHANIC],
        idOf: (entry) => entry.id,
        aspects: () => ['behavior'],
        run: () => {
            const ticked = tickBrewingStand(
                serverContent(),
                standOf(
                    [
                        slotted(
                            'minecraft:splash_potion',
                            0,
                            potionDataOf('minecraft:splash_potion', 'minecraft:awkward')
                        ),
                        slotted('minecraft:dragon_breath', 3)
                    ],
                    1,
                    5
                )
            );
            if (ticked?.brewed !== true)
                return "the stand brewed nothing from an awkward splash potion and dragon's breath";
            const left = blockEntityRecord(ticked.tags).items?.[3];
            if (left === undefined) return MISSING_BOTTLE;
            return left.identifier === 'minecraft:glass_bottle'
                ? undefined
                : `the ingredient slot holds ${left.identifier}, Java a glass bottle`;
        },
        // Only the brew that finished and left its ingredient slot empty waits on the remainder
        // lookup; a brew that fails, or leaves something else, stays a defect.
        classify: (_subject, difference) =>
            difference === MISSING_BOTTLE
                ? {
                      kind: 'deferred',
                      reason: "The recipe book has no crafting remainder lookup, so the last dragon's breath of a brew leaves nothing where Java leaves a glass bottle.",
                      reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/3960'
                  }
                : undefined
    }
];
