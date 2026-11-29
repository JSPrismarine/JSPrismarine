import { javaRandom, selectEnchantments } from '@jsprismarine/enchantments';
import { vanillaItemDefinitions } from '@jsprismarine/items';
import { describe, expect, it, vi } from 'vitest';

import { buildServerContent } from '../content/ServerContent';
import { definitionOf, definitionsOf } from '../content/ContentOptions';
import type { ServerContent } from '../content/ServerContent';
import { fixtureBlockPalette, fixtureItemDefinitions } from '../content/testing';
import type Server from '../Server';
import type PlayerSession from '../player/PlayerSession';
import type { World } from '../world/World';
import { AttributeIds, Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { Item } from '../item/Item';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { EnchantType } from '@jsprismarine/protocol/bedrock/packet/PlayerEnchantOptionsPacket';
import { fakePlayer } from '../testing/fakePlayer.test.helper';
import { stub } from '../testing/stub.test.helper';
import { experienceIn } from '../testing/storePlayer.test.helper';
import { playerKeyOf } from '../playerIdentity';
import { bookshelfPowerAround } from './bookshelves';
import {
    enchantingRows,
    enchantmentSeedOf,
    refreshEnchantOptions,
    rerollEnchantmentSeed,
    shownEnchantOffersOf,
    takeEnchantingRow
} from './enchantingTable';
import { enchantOptionsOf } from '../editions/bedrock/presenter/enchantOptions';
import type { OpenBlockContainer } from '../player/PlayerSession';
import type { SessionPresenter, ShownEnchantOffer } from '../player/presenter/SessionPresenter';
import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';
import { anvilPreview, takeFromAnvil, takeFromAnvilSlots } from './anvil';

/**
 * The enchanting table and the anvil, reachable at last.
 *
 * Both rules live in `@jsprismarine/enchantments` and are checked there
 * against values a Java program produced from the real `java.util.Random`.
 * What is checked here is the server's half: that a seed produces stable rows,
 * that taking one charges the player and lands the enchantment on the stack,
 * that the rows reach the client as a packet it can draw, and that the anvil
 * merges two of the same item the way vanilla does.
 *
 * The enchantment bodies are copied verbatim from Java 26.3's
 * `data/minecraft/enchantment/`.
 */

const MINING = {
    anvil_cost: 1,
    description: { translate: 'enchantment' },
    slots: ['mainhand'],
    supported_items: '#minecraft:enchantable/mining',
    primary_items: '#minecraft:enchantable/mining',
    weight: 10
};

const enchantmentDefinitions = () =>
    new Map([
        [
            'minecraft:efficiency',
            definitionOf('enchantments', 'minecraft:efficiency', {
                ...MINING,
                max_level: 5,
                max_cost: { base: 51, per_level_above_first: 10 },
                min_cost: { base: 1, per_level_above_first: 10 },
                effects: {
                    'minecraft:attributes': [
                        {
                            amount: { type: 'minecraft:levels_squared', added: 1.0 },
                            attribute: 'minecraft:mining_efficiency',
                            id: 'minecraft:enchantment.efficiency',
                            operation: 'add_value'
                        }
                    ]
                }
            })
        ],
        [
            'minecraft:unbreaking',
            definitionOf('enchantments', 'minecraft:unbreaking', {
                ...MINING,
                anvil_cost: 2,
                max_level: 3,
                max_cost: { base: 56, per_level_above_first: 8 },
                min_cost: { base: 5, per_level_above_first: 8 },
                weight: 5,
                effects: {}
            })
        ]
    ]);

const tagDefinitions = () =>
    new Map([
        [
            'item/minecraft:enchantable/mining',
            definitionOf('tags', 'item/minecraft:enchantable/mining', { values: ['minecraft:diamond_pickaxe'] })
        ],
        [
            'item/minecraft:diamond_tool_materials',
            definitionOf('tags', 'item/minecraft:diamond_tool_materials', { values: ['minecraft:diamond'] })
        ],
        [
            'enchantment/minecraft:in_enchanting_table',
            definitionOf('tags', 'enchantment/minecraft:in_enchanting_table', {
                values: ['minecraft:efficiency', 'minecraft:unbreaking']
            })
        ]
    ]);

const content = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({ enchantments: enchantmentDefinitions(), tags: tagDefinitions() }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: [
            ...fixtureItemDefinitions(),
            ...vanillaItemDefinitions().filter(
                ({ identifier }) => identifier === 'minecraft:book' || identifier === 'minecraft:diamond'
            )
        ]
    });

/** A world that is nothing but air and whatever blocks the test names. */
const worldOf = (blocks: ReadonlyMap<string, string> = new Map()) =>
    stub<World>({
        getBlockState: async (x: number, y: number, z: number) =>
            ({ name: blocks.get(`${x},${y},${z}`) ?? 'minecraft:air' }) as never
    });

/** Each scene's player runtime id. Distinct from each other and from
 * real entities' ids, because the enchantment seed is kept by it. */
let nextRuntimeId = 1n << 40n;

const scene = (built: ServerContent, world = worldOf(), random: () => number = () => 0.5) => {
    const sent: NetworkPacket[] = [];
    const shown: { offers: readonly ShownEnchantOffer[]; seed: number }[] = [];
    const attributes = new Attributes(Attributes.getPlayerDefaults());

    const runtimeId = nextRuntimeId++;
    // Its own name, because per-player services are keyed by the name of a player with no XUID,
    // and this file's alone: test files share a module instance (`isolate: false`), so another
    // file's `tester-<id>` would already hold a seed.
    const name = `enchanting-tester-${runtimeId}`;
    const server = stub<Server>({ getContent: () => built, getRandom: () => random });
    const player: PlayerSession = stub<PlayerSession>({
        getType: () => 'minecraft:player',
        getRuntimeId: () => runtimeId,
        getName: () => name,
        keyed: () => ({ key: playerKeyOf({ name, xuid: '' }), server }),
        getServer: () => server,
        getWorld: () => world,
        getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }) as never,
        getEquipment: () => ({}),
        attributes,
        getExperience: () => experienceIn(attributes),
        // What `advancementSubject` reads when the enchant raises
        // `enchanted_item`.
        isSprinting: () => false,
        gamemode: 0,
        isSneaking: () => false,
        isFlying: () => false,
        getFood: () => 20,
        getSaturation: () => 5,
        send: async (packet: NetworkPacket) => void sent.push(packet),
        presenter: stub<SessionPresenter>({
            showEnchantOffers: async (_window, offers, seed) => void shown.push({ offers, seed })
        })
    });

    attributes.setValue(AttributeIds.PlayerLevel, 30);
    return { player, sent, shown, attributes };
};

const pickaxe = () => new Item({ name: 'minecraft:diamond_pickaxe' });
const book = () => new Item({ name: 'minecraft:book', content: content() });

describe('the enchanting table', () => {
    it('uses the server random stream for new and rerolled seeds', () => {
        const draws = [0.25, 0.75];
        const { player } = scene(content(), worldOf(), () => draws.shift() ?? 0);

        expect(enchantmentSeedOf(player.keyed())).toBe(Math.floor(0.25 * 0x7fffffff));
        expect(rerollEnchantmentSeed(player.keyed())).toBe(Math.floor(0.75 * 0x7fffffff));
        expect(draws).toEqual([]);
    });

    it('keeps a seed for each player', () => {
        const first = scene(content()).player;
        const second = scene(content()).player;

        enchantmentSeedOf(first.keyed(), 1234);
        enchantmentSeedOf(second.keyed(), 5678);

        expect(enchantmentSeedOf(first.keyed())).toBe(1234);
        expect(enchantmentSeedOf(second.keyed())).toBe(5678);
    });

    it('keeps the seed under the key the player is saved by', () => {
        const { player } = scene(content());
        const keyed = { key: player.getName(), server: player.getServer() };

        enchantmentSeedOf(keyed, 4321);

        expect(enchantmentSeedOf(player.keyed())).toBe(4321);
        expect(rerollEnchantmentSeed(keyed)).toBe(enchantmentSeedOf(player.keyed()));
    });

    it("lets go of a player's seed when its session is torn down, so a rejoin reads the record", async () => {
        // A name of its own: test files share a module instance (`isolate: false`), so another
        // file's `Tester` may already hold a seed under the default name.
        const { session, world } = fakePlayer({ name: 'SeedReleaseTester' });
        enchantmentSeedOf(session.keyed(), 1234);
        // Read while the record is saved, which is when the save needs it.
        let saved: number | undefined;
        vi.spyOn(world, 'savePlayerData').mockImplementation(
            async () => void (saved = enchantmentSeedOf(session.keyed()))
        );

        await session.leave();

        expect(saved).toBe(1234);
        expect(enchantmentSeedOf(session.keyed(), 99)).toBe(99);
    });

    it('offers the same three rows for the same seed, which is what keeps them still', () => {
        const registry = content().enchantments;

        const first = enchantingRows(registry, pickaxe(), 1234, 15);
        const second = enchantingRows(registry, pickaxe(), 1234, 15);

        expect(first).toHaveLength(3);
        expect(second).toEqual(first);
    });

    it('offers different rows for a different seed', () => {
        const registry = content().enchantments;

        const first = enchantingRows(registry, pickaxe(), 1234, 15);
        const second = enchantingRows(registry, pickaxe(), 4321, 15);

        expect(second).not.toEqual(first);
    });

    it('costs more with more bookshelves', () => {
        const registry = content().enchantments;

        const bare = enchantingRows(registry, pickaxe(), 7, 0);
        const surrounded = enchantingRows(registry, pickaxe(), 7, 15);

        expect(surrounded[2]!.cost).toBeGreaterThan(bare[2]!.cost);
    });

    it('offers nothing for an item the table cannot enchant', () => {
        const registry = content().enchantments;

        const rows = enchantingRows(registry, new Item({ name: 'minecraft:stone' }), 1234, 15);
        expect(rows.every((row) => row.cost === 0)).toBe(true);
    });

    it('turns the rows into options the client can draw', () => {
        const registry = content().enchantments;
        const rows = enchantingRows(registry, pickaxe(), 1234, 15);
        const options = enchantOptionsOf(shownEnchantOffersOf(registry, rows));

        expect(options.length).toBeGreaterThan(0);
        for (const option of options) {
            expect(option.cost).toBeGreaterThan(0);
            expect(option.enchantNetId).toBe(option.enchants.slot + 1);
            // Both are mainhand enchantments, so both land in the held list.
            expect(option.enchants.equipActivatedEnchants).toEqual([]);
            for (const instance of option.enchants.heldActivatedEnchants) {
                expect([EnchantType.EFFICIENCY, EnchantType.UNBREAKING]).toContain(instance.enchantType);
                expect(instance.enchantLevel).toBeGreaterThan(0);
            }
        }
    });

    describe('taking a row', () => {
        it('puts the drawn enchantments on the stack and charges the levels', () => {
            const { player, attributes } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            const rows = enchantingRows(registry, pickaxe(), seed, 15);
            const row = rows.findIndex((entry) => entry.picks.length > 0);

            const result = takeEnchantingRow(registry, player, pickaxe(), seed, 15, row);

            expect(result).toBeDefined();
            expect(result!.stack.getEnchantments().size).toBeGreaterThan(0);
            expect([...result!.stack.getEnchantments()]).toEqual(
                rows[row]!.picks.map((pick) => [pick.enchantment, pick.level])
            );
            // The row's place, not its cost: one level for the top row, three for the bottom.
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30 - (row + 1));
        });

        it("asks for the row's cost in levels and takes no more than the row's place", () => {
            const { player, attributes } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            const rows = enchantingRows(registry, pickaxe(), seed, 15);
            const row = rows.length - 1;
            const cost = rows[row]!.cost;
            attributes.setValue(AttributeIds.PlayerLevel, cost - 1);
            expect(takeEnchantingRow(registry, player, pickaxe(), seed, 15, row)).toBeUndefined();

            attributes.setValue(AttributeIds.PlayerLevel, cost);
            expect(takeEnchantingRow(registry, player, pickaxe(), seed, 15, row)?.cost).toBe(3);
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(cost - 3);
        });

        it('enchants for a player with infinite materials and no levels, who keeps none', () => {
            const { player, attributes } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            attributes.setValue(AttributeIds.PlayerLevel, 0);

            expect(takeEnchantingRow(registry, player, pickaxe(), seed, 15, 2, true)).toBeDefined();
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(0);
        });

        it('turns a book into an enchanted book, which gives up one of several enchantments drawn', () => {
            const { player } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            const rows = enchantingRows(registry, book(), seed, 15);
            const row = rows.findIndex((entry) => entry.picks.length > 0);
            const drawn = selectEnchantments(
                registry,
                javaRandom(seed + row),
                book().asPredicateStack(),
                rows[row]!.cost
            );

            const result = takeEnchantingRow(registry, player, book(), seed, 15, row);

            expect(result?.stack.getName()).toBe('minecraft:enchanted_book');
            expect(result?.stack.getEnchantments().size).toBe(drawn.length > 1 ? drawn.length - 1 : drawn.length);
        });

        it('rerolls the seed, so the next item is a fresh draw', () => {
            const { player } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            const row = enchantingRows(registry, pickaxe(), seed, 15).findIndex((entry) => entry.picks.length > 0);

            takeEnchantingRow(registry, player, pickaxe(), seed, 15, row);
            expect(enchantmentSeedOf(player.keyed())).not.toBe(seed);
        });

        it('refuses a player who cannot pay, and charges them nothing', () => {
            const { player, attributes } = scene(content());
            const registry = content().enchantments;
            const seed = enchantmentSeedOf(player.keyed(), 1234);
            const row = enchantingRows(registry, pickaxe(), seed, 15).findIndex((entry) => entry.picks.length > 0);
            attributes.setValue(AttributeIds.PlayerLevel, 0);

            expect(takeEnchantingRow(registry, player, pickaxe(), seed, 15, row)).toBeUndefined();
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(0);
        });

        it('refuses an empty row', () => {
            const { player } = scene(content());
            const registry = content().enchantments;
            const stone = new Item({ name: 'minecraft:stone' });

            expect(takeEnchantingRow(registry, player, stone, 1234, 15, 0)).toBeUndefined();
        });
    });

    describe('showing the table', () => {
        const table = (stack: Item | null): OpenBlockContainer => ({
            windowId: 1,
            position: new Vector3(0, 64, 0),
            identifier: 'minecraft:enchanting_table',
            screen: WindowTypes.ENCHANTMENT,
            inputs: [stack, null],
            bookshelfPower: 0
        });
        const noShelves = { loadedBlockAt: () => undefined };

        it('shows the rows for an enchantable stack, with the seed that drew them', async () => {
            const { player, shown } = scene(content());
            const seed = rerollEnchantmentSeed(player.keyed());

            await refreshEnchantOptions(player, table(pickaxe()), content().enchantments, noShelves);

            expect(shown.at(-1)?.seed).toBe(seed);
            expect(shown.at(-1)?.offers.some((offer) => offer.cost > 0 && offer.clue !== undefined)).toBe(true);
        });

        it('clears the table for an empty slot', async () => {
            const { player, shown } = scene(content());

            await refreshEnchantOptions(player, table(null), content().enchantments, noShelves);

            expect(shown.at(-1)?.offers).toEqual([]);
        });
    });
});

describe('bookshelfPowerAround', () => {
    it('is zero with nothing around the table', async () => {
        expect(await bookshelfPowerAround(worldOf(), { x: 0, y: 64, z: 0 })).toBe(0);
    });

    it('counts a shelf two blocks out with the gap clear', async () => {
        const blocks = new Map([['2,64,0', 'minecraft:bookshelf']]);

        expect(await bookshelfPowerAround(worldOf(blocks), { x: 0, y: 64, z: 0 })).toBe(1);
    });

    it('stops counting it when the gap is filled, which is why the ring has one', async () => {
        const blocks = new Map([
            ['2,64,0', 'minecraft:bookshelf'],
            ['1,64,0', 'minecraft:stone']
        ]);

        expect(await bookshelfPowerAround(worldOf(blocks), { x: 0, y: 64, z: 0 })).toBe(0);
    });

    it('caps at fifteen, which is where the formula stops caring', async () => {
        const blocks = new Map<string, string>();
        for (let x = -2; x <= 2; x += 1) {
            for (let z = -2; z <= 2; z += 1) {
                if (Math.abs(x) === 2 || Math.abs(z) === 2) {
                    blocks.set(`${x},64,${z}`, 'minecraft:bookshelf');
                    blocks.set(`${x},65,${z}`, 'minecraft:bookshelf');
                }
            }
        }

        expect(await bookshelfPowerAround(worldOf(blocks), { x: 0, y: 64, z: 0 })).toBe(15);
    });
});

describe('the anvil', () => {
    it('merges two equal levels into one above, and charges for it', () => {
        const registry = content().enchantments;
        const base = pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 });
        const addition = pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 });

        const preview = anvilPreview(registry, { base, addition });

        expect(preview.stack?.getEnchantmentLevel('minecraft:unbreaking')).toBe(3);
        expect(preview.cost).toBeGreaterThan(0);
    });

    it('takes the larger of two unequal levels', () => {
        const registry = content().enchantments;
        const base = pickaxe().withEnchantments({ 'minecraft:unbreaking': 1 });
        const addition = pickaxe().withEnchantments({ 'minecraft:unbreaking': 3 });

        expect(anvilPreview(registry, { base, addition }).stack?.getEnchantmentLevel('minecraft:unbreaking')).toBe(3);
    });

    it('caps at the enchantment maximum, however many copies go in', () => {
        const registry = content().enchantments;
        const base = pickaxe().withEnchantments({ 'minecraft:unbreaking': 3 });
        const addition = pickaxe().withEnchantments({ 'minecraft:unbreaking': 3 });

        expect(anvilPreview(registry, { base, addition }).stack?.getEnchantmentLevel('minecraft:unbreaking')).toBe(3);
    });

    it('charges the player and hands the stack over', () => {
        const { player, attributes } = scene(content());
        const registry = content().enchantments;
        const base = pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 });
        const addition = pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 });
        const cost = anvilPreview(registry, { base, addition }).cost;

        const outcome = takeFromAnvil(registry, player, { base, addition });

        expect(outcome?.stack.getEnchantmentLevel('minecraft:unbreaking')).toBe(3);
        expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30 - cost);
    });

    it('refuses a player who cannot pay, and charges them nothing', () => {
        const { player, attributes } = scene(content());
        const registry = content().enchantments;
        attributes.setValue(AttributeIds.PlayerLevel, 0);

        const outcome = takeFromAnvil(registry, player, {
            base: pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 }),
            addition: pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 })
        });

        expect(outcome).toBeUndefined();
        expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(0);
    });

    it('keeps the work penalty it raised on the result, so the next combination costs more', () => {
        const registry = content().enchantments;
        const merge = (base: Item) =>
            anvilPreview(registry, { base, addition: pickaxe().withEnchantments({ 'minecraft:unbreaking': 1 }) });
        const first = merge(pickaxe().withEnchantments({ 'minecraft:unbreaking': 1 }));

        expect(first.stack?.getComponents()['minecraft:repair_cost']).toBe(1);
        expect(merge(first.stack!.withEnchantments({ 'minecraft:unbreaking': 1 })).cost).toBeGreaterThan(first.cost);
    });

    it('spends the materials a repair used and leaves the rest in the right slot', () => {
        const { player } = scene(content());
        const registry = content().enchantments;
        const base = pickaxe();
        base.durability = 1;
        const inputs: (Item | null)[] = [base, new Item({ name: 'minecraft:diamond', count: 10, content: content() })];

        const outcome = takeFromAnvilSlots(registry, player, inputs);

        expect(outcome?.materialCost).toBeGreaterThan(0);
        expect([inputs[0], inputs[1]?.getAmount()]).toEqual([null, 10 - outcome!.materialCost]);
    });

    it('uses up the right stack in a merge, and pays no levels for a player with infinite materials', () => {
        const { player, attributes } = scene(content());
        const registry = content().enchantments;
        const inputs: (Item | null)[] = [
            pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 }),
            pickaxe().withEnchantments({ 'minecraft:unbreaking': 2 })
        ];

        expect(takeFromAnvilSlots(registry, player, inputs, undefined, true)).toBeDefined();
        expect([inputs[0], inputs[1], attributes.getValue(AttributeIds.PlayerLevel)]).toEqual([null, null, 30]);
    });
});
