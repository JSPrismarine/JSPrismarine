import { item_table as ItemTable } from '@jsprismarine/bedrock-data';
import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

import type Server from '../../../Server';
import CraftingInput from '../../../crafting/CraftingInput';
import { fixtureRecipeContent } from '../../../content/testing';
import HumanInventory from '../../../inventory/HumanInventory';
import { Item } from '../../../item/Item';
import { stubPlayerPort } from '../../../testing/playerPort.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import { serverInputContext } from '../../../testing/serverInputContext.test.helper';
import type { World } from '../../../world/World';
import type PlayerSession from '../../../player/PlayerSession';
import type { OpenBlockContainer } from '../../../player/PlayerSession';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import ItemStackResponsePacket from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import type { ItemStackResponse } from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import ItemStackRequestHandler from './ItemStackRequestHandler';
import { bedrockStackAnswers } from '../stackAnswers';
import type { SessionPresenter } from '../../../player/presenter/SessionPresenter';
import { testKernel } from '../../../testing/kernel.test.helper';

/**
 * A session on a Bedrock Dedicated Server 1.26.52.3, recorded through the proxy with the
 * retail client: the inventory at the join, every `ItemStackRequest` the client sent, and the
 * `ItemStackResponse` BDS answered each with. Moving, splitting, merging and swapping stacks,
 * crafting in the inventory's grid and at a table, and putting the grid back on closing it.
 * Drops and blocks placed travel as legacy transactions instead; their `set` lines say what
 * each left in its slot, so the replay holds what BDS held.
 *
 * Recipes are named by BDS's numbers, which this server does not share, so each line also says
 * which recipe that number is; the replay renames it to the net id this server's crafting packet
 * gave the same Java recipe, and the handler matches the grid against that recipe.
 */
const FIXTURE = new URL('./__fixtures__/bds-1.26.52-item-stack-requests.ndjson', import.meta.url);

interface StackLine {
    slot: number;
    name: string;
    count: number;
    meta: number;
    blockRuntimeId: number;
    stackNetworkId: number;
}

// Parsed JSON is a boundary the compiler cannot see; each line is read by its `kind`.
const lines = fs
    .readFileSync(FIXTURE, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as { kind: string } & Record<string, unknown>);

const itemOf = ({ name, count, meta, blockRuntimeId }: Omit<StackLine, 'slot' | 'stackNetworkId'>): Item =>
    new Item({ runtimeId: ItemTable[name]?.runtime_id ?? 0, name, meta, count, blockRuntimeId });

/** The Java recipe each of BDS's recipe ids in the recording is. */
const JAVA_RECIPE_OF: Readonly<Record<string, string>> = {
    'minecraft:wooden_pickaxe': 'minecraft:wooden_pickaxe',
    'minecraft:stick': 'minecraft:stick',
    WoodPressurePlate_recipeId: 'minecraft:oak_pressure_plate',
    'minecraft:WorkBench_recipeId': 'minecraft:crafting_table'
};

/** Those Java recipes, as vanilla's data pack writes them. */
const JAVA_RECIPES = {
    'minecraft:wooden_pickaxe': {
        type: 'minecraft:crafting_shaped',
        pattern: ['XXX', ' # ', ' # '],
        key: { '#': 'minecraft:stick', X: '#minecraft:planks' },
        result: { id: 'minecraft:wooden_pickaxe' }
    },
    'minecraft:stick': {
        type: 'minecraft:crafting_shaped',
        pattern: ['#', '#'],
        key: { '#': '#minecraft:planks' },
        result: { id: 'minecraft:stick', count: 4 }
    },
    'minecraft:oak_pressure_plate': {
        type: 'minecraft:crafting_shaped',
        pattern: ['##'],
        key: { '#': 'minecraft:oak_planks' },
        result: { id: 'minecraft:oak_pressure_plate' }
    },
    'minecraft:crafting_table': {
        type: 'minecraft:crafting_shaped',
        pattern: ['##', '##'],
        key: { '#': '#minecraft:planks' },
        result: { id: 'minecraft:crafting_table' }
    }
};

/** An answer as both sides are compared: which request, whether it was accepted, and the slots. */
interface Answer {
    requestId: number;
    result: number;
    containers: Array<{ container: number; slots: Array<{ slot: number; count: number; stackNetworkId: number }> }>;
}

const fromResponse = (response: ItemStackResponse): Answer => ({
    requestId: response.requestId,
    result: response.result,
    containers: response.containers.map(({ container, slots }) => ({
        container: container.containerId,
        slots: slots.map(({ slot, count, itemStackId }) => ({ slot, count, stackNetworkId: itemStackId }))
    }))
});

/**
 * Answers as text, with stack network ids written by what they say rather than by number.
 *
 * Each server picks its own numbers, so a stack the replay started with is written by its BDS
 * id on both sides, and every other id by the order in which it first appeared in that
 * side's answers. Two answers then read the same exactly when the same stacks kept their ids
 * and new ones were made in the same places.
 * @param answers - one side's answers, in order.
 * @param seeded - the starting stacks, by this side's id, to BDS's.
 */
const write = (answers: Answer[], seeded: ReadonlyMap<number, number>): string[] => {
    const order = new Map<number, number>();
    const name = (id: number): string => {
        if (id === 0) return '0';
        const start = seeded.get(id);
        if (start !== undefined) return String(start);
        if (!order.has(id)) order.set(id, order.size + 1);
        return `new${order.get(id)}`;
    };

    return answers.map(
        ({ requestId, result, containers }) =>
            `${requestId} ${result === 0 ? 'OK' : `error ${result}`}` +
            containers
                .map(
                    ({ container, slots }) =>
                        ` ${container}{${slots.map(({ slot, count, stackNetworkId }) => `${slot}:${count}#${name(stackNetworkId)}`).join(' ')}}`
                )
                .join('')
    );
};

/** Replays the recorded requests against this server's handler, from the recorded inventory. */
const replay = async () => {
    const inventory = new HumanInventory();
    // This server's id for each starting stack, to BDS's.
    const seeded = new Map<number, number>();
    const startLine = lines.find((line) => line.kind === 'inventory')!;
    // Parsed JSON: the inventory line's slots are written by the fixture builder in this shape.
    for (const stack of startLine.slots as StackLine[]) {
        const item = itemOf(stack).withCount(stack.count);
        inventory.container('inventory').set(stack.slot, item);
        seeded.set(inventory.assignStackNetworkId(item), stack.stackNetworkId);
    }

    const content = fixtureRecipeContent(JAVA_RECIPES);
    // BDS's number for each recipe in the recording, to this server's.
    const netIds = new Map(
        lines
            .filter((line) => line.kind === 'recipe')
            .map((line) => {
                const java = JAVA_RECIPE_OF[String(line.id)];
                const netId = java === undefined ? undefined : content.recipes.netIds.get(java);
                if (netId === undefined) throw new Error(`the replay has no recipe for BDS's ${String(line.id)}`);
                return [Number(line.netId), netId] as const;
            })
    );
    const server: Server = stub<Server>({
        // A bus no one listens on.
        getKernel: () => testKernel(),
        getLogger: () => stub<Logger>({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }),
        getContent: () => content
    });

    const sent: NetworkPacket[] = [];
    const craftingInput = new CraftingInput();
    const world = stub<World>({
        dropContents: async () => {},
        dropFromPlayer: async () => {},
        loadedBlockAt: () => ({ name: 'minecraft:crafting_table', states: {} })
    });
    // The player crafted at a table, whose nine grid slots are refused with no table open. The
    // recording does not say when the screen opened, so the replay keeps one open throughout:
    // nothing else in it reads the open screen.
    const table: OpenBlockContainer = {
        windowId: 1,
        position: new Vector3(0, 0, 0),
        identifier: 'minecraft:crafting_table',
        screen: WindowTypes.WORKBENCH,
        inputs: [null, null, null],
        bookshelfPower: 0
    };
    const session = stub<PlayerSession>({
        getOpenBlockContainer: () => table,
        getPosition: () => table.position,
        getPlayer: () => stubPlayerPort({ getInventory: () => inventory, getCraftingInput: () => craftingInput }),
        getServer: () => server,
        getWorld: () => world,
        send: async (packet) => void sent.push(packet),
        presenter: stub<SessionPresenter>({
            answerStackRequests: () => bedrockStackAnswers(inventory, async (packet) => void sent.push(packet))
        })
    });

    for (const line of lines) {
        if (line.kind === 'set') {
            // A drop or a block placed, which travels as a legacy transaction and not as a
            // request: the slot simply holds less.
            const slot = Number(line.slot);
            const count = Number(line.count);
            const held = inventory.container('inventory').get(slot);
            if (count === 0) inventory.container('inventory').set(slot, null);
            else inventory.container('inventory').set(slot, held?.withCount(count) ?? null);
        } else if (line.kind === 'request') {
            const packet = new ItemStackRequestPacket(Buffer.from(String(line.payload), 'base64'));
            packet.decode();
            for (const request of packet.requests) {
                for (const action of request.actions) {
                    if (action.recipeNetId !== undefined) action.recipeNetId = netIds.get(action.recipeNetId);
                }
            }
            const { context, settled } = serverInputContext(server, session);
            new ItemStackRequestHandler().handle(packet, context);
            await settled();
        }
    }

    const ours = sent
        .filter((packet): packet is ItemStackResponsePacket => packet instanceof ItemStackResponsePacket)
        .flatMap((packet) => packet.responses.map(fromResponse));
    // Parsed JSON again; the response lines are written by the fixture builder in this shape.
    const theirs = lines.filter((line) => line.kind === 'response') as unknown as Answer[];

    return {
        actual: write(ours, seeded),
        expected: write(theirs, new Map([...seeded.values()].map((id) => [id, id])))
    };
};

describe('ItemStackRequestHandler against a Bedrock Dedicated Server session', () => {
    it('answers every recorded request as BDS did', async () => {
        const { expected, actual } = await replay();

        expect(expected).toHaveLength(69);
        expect(actual).toEqual(expected);
    });
});
