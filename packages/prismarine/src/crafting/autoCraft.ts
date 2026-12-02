/**
 * Checking a recipe-book craft that spends its ingredients from anywhere in the player's grid
 * and inventory, as a Bedrock client's automatic craft names each stack it spends.
 */
import type { Ingredient as JavaIngredient } from '@jsprismarine/recipes';
import { ingredientAccepts } from '@jsprismarine/recipes';

import type { Item } from '../item/Item';
import { javaStackOf } from './craftedStacks';

/** A recipe ingredient and the number of its items one craft consumes. */
export interface CraftingRequirement {
    readonly count: number;
    matches(item: Item): boolean;
}

/** One concrete inventory stack contribution to an automatic recipe-book craft. */
export interface ConsumedCraftingInput {
    readonly item: Item;
    readonly count: number;
}

/** Makes item requirements from a Java recipe ingredient resolved by the content recipe book. */
export const javaRequirement = (ingredient: JavaIngredient): CraftingRequirement => ({
    count: 1,
    matches: (item) => {
        const stack = javaStackOf(item);
        return stack !== undefined && ingredientAccepts(ingredient, stack);
    }
});

/** Whether the requested consume steps supply exactly one recipe's ingredients per craft. */
export const autoCraftInputsMatch = (
    requirements: readonly CraftingRequirement[],
    crafts: number,
    spent: readonly ConsumedCraftingInput[]
): boolean => {
    const demand = requirements.map((requirement) => requirement.count * crafts);
    if (demand.some((count) => !Number.isSafeInteger(count) || count < 1)) return false;

    const totalDemand = demand.reduce((sum, count) => sum + count, 0);
    const totalSupply = spent.reduce((sum, input) => sum + input.count, 0);
    if (totalDemand === 0 || totalDemand !== totalSupply) return false;

    // Recipe ingredients and consumed stacks form a small capacity matching problem. Max flow
    // handles overlapping tags without letting a broad ingredient claim the only item a later
    // exact ingredient can use.
    const itemStart = 1;
    const ingredientStart = itemStart + spent.length;
    const sink = ingredientStart + requirements.length;
    const graph: { to: number; reverse: number; capacity: number }[][] = Array.from({ length: sink + 1 }, () => []);
    const addEdge = (from: number, to: number, capacity: number): void => {
        const forward = { to, reverse: graph[to]!.length, capacity };
        const reverse = { to: from, reverse: graph[from]!.length, capacity: 0 };
        graph[from]!.push(forward);
        graph[to]!.push(reverse);
    };

    spent.forEach((input, index) => {
        const itemNode = itemStart + index;
        addEdge(0, itemNode, input.count);
        requirements.forEach((requirement, ingredient) => {
            if (requirement.matches(input.item)) addEdge(itemNode, ingredientStart + ingredient, input.count);
        });
    });
    demand.forEach((count, index) => addEdge(ingredientStart + index, sink, count));

    let flow = 0;
    for (;;) {
        const previousNode = Array<number>(graph.length).fill(-1);
        const previousEdge = Array<number>(graph.length).fill(-1);
        const queue = [0];
        previousNode[0] = 0;

        for (let head = 0; head < queue.length && previousNode[sink] === -1; head++) {
            const node = queue[head]!;
            graph[node]!.forEach((edge, index) => {
                if (edge.capacity > 0 && previousNode[edge.to] === -1) {
                    previousNode[edge.to] = node;
                    previousEdge[edge.to] = index;
                    queue.push(edge.to);
                }
            });
        }
        if (previousNode[sink] === -1) return false;

        let amount = Number.POSITIVE_INFINITY;
        for (let node = sink; node !== 0; node = previousNode[node]!) {
            amount = Math.min(amount, graph[previousNode[node]!]![previousEdge[node]!]!.capacity);
        }
        for (let node = sink; node !== 0; node = previousNode[node]!) {
            const parent = previousNode[node]!;
            const edge = graph[parent]![previousEdge[node]!]!;
            edge.capacity -= amount;
            graph[node]![edge.reverse]!.capacity += amount;
        }
        flow += amount;
        if (flow === totalDemand) return true;
    }
};
