import { describe, expect, it } from 'vitest';
import { bedrockBlockStateToJava, javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { bindFamily, heldItem } from '../harness';
import { beaconLevels } from '../rules/beacon';
import {
    chestOpeningBlocked,
    CAULDRON_BOTTLE_LEVELS,
    CAULDRON_FULL,
    cauldronFamily,
    COMPOSTER_FULL,
    composterFamily,
    containerFamily,
    flowerPotFamily,
    furnaceFamily,
    HOT_FLOOR,
    MAGMA_DAMAGE,
    pairedPosition,
    utilityFamily
} from './containers';

const origin = { x: 0, y: 0, z: 0 };

describe('containerFamily', () => {
    it('gives a chest its slots and faces it toward the placer', () => {
        // Java's `ChestBlock.getStateForPlacement` takes the placer's horizontal direction
        // opposed, so the lid faces the player, and the identity state mapping keeps that
        // value in Bedrock's `minecraft:cardinal_direction`. This placer stands north of
        // the chest looking south, so the chest faces north.
        const harness = bindFamily(containerFamily, 'minecraft:chest');
        harness.dimension.set(origin, 'minecraft:chest', { 'minecraft:cardinal_direction': 'south' });

        harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 0, z: -4 } } });

        expect(harness.dimension.getBlockData(origin)?.capacity).toBe(27);
        expect(harness.dimension.stateAt(origin, 'minecraft:cardinal_direction')).toBe('north');
    });

    it('faces a placed shulker box toward the face it was placed against', () => {
        // Java's `ShulkerBoxBlock.getStateForPlacement` takes `getClickedFace`, and Bedrock keeps
        // the facing in the block entity's byte, which numbers the faces down, up, north, south,
        // west, east.
        const faces = ['down', 'up', 'north', 'south', 'west', 'east'] as const;

        for (const [facing, face] of faces.entries()) {
            for (const identifier of ['minecraft:undyed_shulker_box', 'minecraft:magenta_shulker_box']) {
                const harness = bindFamily(containerFamily, identifier);
                harness.dimension.set(origin, identifier);

                harness.place(origin, { face, placedBy: { identifier: 'minecraft:player', position: origin, yaw: 0 } });

                expect(harness.dimension.getBlockData(origin)?.['facing'], `${identifier} on ${face}`).toBe(facing);
                expect(harness.dimension.getBlockData(origin)?.capacity).toBe(27);
            }
        }
    });

    it('leaves the facing of a shulker box nobody placed against a face to its block entity default', () => {
        const harness = bindFamily(containerFamily, 'minecraft:undyed_shulker_box');
        harness.dimension.set(origin, 'minecraft:undyed_shulker_box');

        harness.place(origin);

        expect(harness.dimension.getBlockData(origin)).not.toHaveProperty('facing');
    });

    it('turns a placed decorated pot with the placer', () => {
        // Java's `DecoratedPotBlock.getStateForPlacement` keeps the placer's horizontal
        // direction unopposed, and the Geyser-derived table spells it in the pot's
        // numeric `direction` on the compass order: north 0, east 1, south 2, west 3.
        const placements = [
            { yaw: 180, direction: 0 }, // looking north
            { yaw: 270, direction: 1 }, // looking east
            { yaw: 0, direction: 2 }, // looking south
            { yaw: 90, direction: 3 } // looking west
        ] as const;

        for (const { yaw, direction } of placements) {
            const harness = bindFamily(containerFamily, 'minecraft:decorated_pot');
            harness.dimension.set(origin, 'minecraft:decorated_pot', { direction: 2 });

            harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: origin, yaw } });

            expect(harness.dimension.stateAt(origin, 'direction')).toBe(direction);
        }
    });

    describe('pairing', () => {
        const chest = 'minecraft:chest';
        // Yaw 0 looks south, so a chest placed by this placer faces north.
        const placer = { identifier: 'minecraft:player', position: origin, yaw: 0 };
        const east = { x: origin.x + 1, y: origin.y, z: origin.z };
        const south = { x: origin.x, y: origin.y, z: origin.z + 1 };
        const setup = (partnerAt: typeof east, partnerFacing: string) => {
            const harness = bindFamily(containerFamily, chest);
            harness.dimension.set(partnerAt, chest, { 'minecraft:cardinal_direction': partnerFacing });
            harness.dimension.setBlockData(partnerAt, { capacity: 27, items: [] });
            harness.dimension.set(origin, chest, { 'minecraft:cardinal_direction': 'south' });
            return harness;
        };

        it('joins a chest to its side that faces the same way, both ways', () => {
            const harness = setup(east, 'north');
            harness.place(origin, { placedBy: placer, face: 'up' });

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toEqual(east);
            expect(pairedPosition(harness.dimension.getBlockData(east))).toEqual(origin);
        });

        it('leaves a chest beside it that faces another way, and one in front or behind', () => {
            const turned = setup(east, 'east');
            turned.place(origin, { placedBy: placer, face: 'up' });
            expect(pairedPosition(turned.dimension.getBlockData(origin))).toBeUndefined();

            const behind = setup(south, 'north');
            behind.place(origin, { placedBy: placer, face: 'up' });
            expect(pairedPosition(behind.dimension.getBlockData(origin))).toBeUndefined();
        });

        it('joins nothing beside it when its placer sneaks', () => {
            const harness = setup(east, 'north');
            harness.place(origin, { placedBy: placer, face: 'up', sneaking: true });

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toBeUndefined();
            expect(pairedPosition(harness.dimension.getBlockData(east))).toBeUndefined();
        });

        it("joins the chest a sneaking placer clicked the side of, turning to face that chest's way", () => {
            // The placer clicks the west face of a chest facing south, so the new chest lands
            // west of it and turns from north to south to match.
            const harness = setup(east, 'south');
            harness.place(origin, { placedBy: placer, face: 'west', sneaking: true });

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toEqual(east);
            expect(harness.dimension.stateAt(origin, 'minecraft:cardinal_direction')).toBe('south');
        });

        it("joins nothing when a sneaking placer clicked a chest's front", () => {
            const harness = setup(east, 'east');
            harness.place(origin, { placedBy: placer, face: 'west', sneaking: true });

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toBeUndefined();
        });
    });

    describe('copper chests', () => {
        const placer = { identifier: 'minecraft:player', position: origin, yaw: 0 };
        const east = { x: origin.x + 1, y: origin.y, z: origin.z };
        const facingNorth = { 'minecraft:cardinal_direction': 'north' };
        const pairWith = (placed: string, partner: string) => {
            const harness = bindFamily(containerFamily, placed);
            harness.dimension.set(east, partner, facingNorth);
            harness.dimension.setBlockData(east, { capacity: 27, items: [] });
            harness.dimension.set(origin, placed, { 'minecraft:cardinal_direction': 'south' });
            harness.place(origin, { placedBy: placer, face: 'up' });
            return harness;
        };

        it("pairs with a copper chest of another stage and becomes the less oxidized, as Java's CopperChestBlock does", () => {
            const harness = pairWith('minecraft:weathered_copper_chest', 'minecraft:exposed_copper_chest');

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toEqual(east);
            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:exposed_copper_chest');
        });

        it('comes down unwaxed when only one of the pair was waxed', () => {
            const harness = pairWith('minecraft:waxed_copper_chest', 'minecraft:oxidized_copper_chest');

            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:copper_chest');
        });

        it('never pairs a copper chest with a wooden one', () => {
            const harness = pairWith('minecraft:copper_chest', 'minecraft:chest');

            expect(pairedPosition(harness.dimension.getBlockData(origin))).toBeUndefined();
        });

        it('turns into what its partner became, so a pair waxes and oxidizes as one', () => {
            const harness = pairWith('minecraft:copper_chest', 'minecraft:copper_chest');
            harness.dimension.set(origin, 'minecraft:waxed_copper_chest', facingNorth);

            harness.neighborChanged(east, 'west');

            expect(harness.dimension.identifierAt(east)).toBe('minecraft:waxed_copper_chest');
        });

        it('oxidizes the left half of a pair on a random tick and leaves the right half to follow', () => {
            // Both face north, so the chest at the origin has its partner clockwise, to the east,
            // which makes it Java's left half.
            const harness = pairWith('minecraft:copper_chest', 'minecraft:copper_chest');

            harness.dimension.queueRandom(0);
            harness.randomTick(east);
            expect(harness.dimension.identifierAt(east)).toBe('minecraft:copper_chest');

            harness.dimension.queueRandom(0);
            harness.randomTick(origin);
            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:exposed_copper_chest');
        });
    });

    it('spills a chest and keeps a shulker box packed', () => {
        const chest = bindFamily(containerFamily, 'minecraft:chest');
        chest.dimension.set(origin, 'minecraft:chest');
        chest.dimension.setBlockData(origin, { capacity: 27, items: [{ identifier: 'minecraft:stone', count: 4 }] });

        chest.breakBlock(origin);

        expect(chest.dimension.drops.map((entry) => entry.drop.identifier)).toEqual([
            'minecraft:stone',
            'minecraft:chest'
        ]);

        const box = bindFamily(containerFamily, 'minecraft:undyed_shulker_box');
        box.dimension.set(origin, 'minecraft:undyed_shulker_box');
        box.dimension.setBlockData(origin, { capacity: 27, items: [{ identifier: 'minecraft:stone', count: 4 }] });

        box.breakBlock(origin);

        expect(box.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:undyed_shulker_box']);
    });

    it('marks a barrel open while a player uses it', () => {
        const harness = bindFamily(containerFamily, 'minecraft:barrel');
        harness.dimension.set(origin, 'minecraft:barrel', { open_bit: false, facing_direction: 1 });

        expect(harness.interact(origin)).toBe(true);
        expect(harness.dimension.stateAt(origin, 'open_bit')).toBe(true);
    });
});

describe('furnaceFamily', () => {
    it('gives a furnace three slots and spills them on break', () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:furnace');
        harness.dimension.set(origin, 'minecraft:furnace', { 'minecraft:cardinal_direction': 'south' });

        harness.place(origin);

        expect(harness.dimension.getBlockData(origin)?.capacity).toBe(3);

        harness.dimension.setBlockData(origin, { capacity: 3, items: [{ identifier: 'minecraft:coal', count: 1 }] });
        harness.breakBlock(origin);

        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual([
            'minecraft:coal',
            'minecraft:furnace'
        ]);
    });

    it('keeps furnace contents when the block becomes its lit variant', () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:lit_furnace');
        harness.dimension.set(origin, 'minecraft:lit_furnace');
        harness.dimension.setBlockData(origin, {
            items: [{ identifier: 'minecraft:iron_ore', count: 1 }],
            capacity: 3
        });

        harness.place(origin, { previous: { identifier: 'minecraft:furnace' } });

        expect(harness.dimension.getBlockData(origin)?.items?.[0]).toEqual({
            identifier: 'minecraft:iron_ore',
            count: 1
        });
    });

    it('faces a placed furnace toward the placer', () => {
        // Java's `AbstractFurnaceBlock.getStateForPlacement` opposes the placer's horizontal
        // direction, so the mouth faces the player who placed it.
        const harness = bindFamily(furnaceFamily, 'minecraft:furnace');
        harness.dimension.set(origin, 'minecraft:furnace', { 'minecraft:cardinal_direction': 'south' });

        harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 0, z: -4 } } });

        expect(harness.dimension.stateAt(origin, 'minecraft:cardinal_direction')).toBe('north');
    });

    it('turns a placed campfire with the placer rather than against them', () => {
        // Campfires share the family with furnaces but not the rule: Java's
        // `CampfireBlock.getStateForPlacement` keeps the placer's own horizontal direction,
        // so the logs lie the way the placer looks.
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(origin, 'minecraft:campfire', {
            extinguished: false,
            'minecraft:cardinal_direction': 'west'
        });

        harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 0, z: -4 } } });

        expect(harness.dimension.stateAt(origin, 'minecraft:cardinal_direction')).toBe('south');
    });

    it('puts a campfire out when water sits on it', () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(origin, 'minecraft:campfire', {
            extinguished: false,
            'minecraft:cardinal_direction': 'south'
        });
        harness.dimension.set({ x: 0, y: 1, z: 0 }, 'minecraft:water');

        harness.neighborChanged(origin, 'up');

        expect(harness.dimension.stateAt(origin, 'extinguished')).toBe(true);
        expect(harness.dimension.sounds.map((entry) => entry.name)).toEqual(['random.fizz']);
    });

    it('does not fizz again at a campfire that is already out', () => {
        // Every neighbor change reaches the block under water, not just the one that put it
        // out, so an unconditional fizz is a sound every time anything near it moves.
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(origin, 'minecraft:campfire', {
            extinguished: true,
            'minecraft:cardinal_direction': 'south'
        });
        harness.dimension.set({ x: 0, y: 1, z: 0 }, 'minecraft:water');

        for (let change = 0; change < 5; change++) harness.neighborChanged(origin, 'up');

        expect(harness.dimension.sounds).toEqual([]);
    });
});

describe('furnaceFamily relighting', () => {
    it('relights an extinguished campfire with flint and steel and leaves a lit one alone', () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(origin, 'minecraft:campfire', { extinguished: true });

        expect(harness.interact(origin)).toBeUndefined();
        expect(harness.dimension.stateAt(origin, 'extinguished')).toBe(true);

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:flint_and_steel') })).toBe(true);
        expect(harness.dimension.stateAt(origin, 'extinguished')).toBe(false);

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:flint_and_steel') })).toBeUndefined();
    });

    it('leaves a furnace, which has no flame state, to the next handler', () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:furnace');
        harness.dimension.set(origin, 'minecraft:furnace');

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:flint_and_steel') })).toBeUndefined();
    });
});

describe('cauldronFamily', () => {
    const emptyCauldron = (liquid = 'water') => {
        const harness = bindFamily(cauldronFamily, 'minecraft:cauldron');
        harness.dimension.set(origin, 'minecraft:cauldron', { fill_level: 0, cauldron_liquid: liquid });
        return harness;
    };

    // The container comes back in the answer for the host to put in the hand. Dropped on the
    // ground beside a held one the host never charged, every pour paid out a free bucket.
    it('takes a whole bucket and gives the empty one back', () => {
        const harness = emptyCauldron();

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:water_bucket') })).toEqual({
            consumed: true,
            heldItemBecomes: 'minecraft:bucket'
        });

        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(CAULDRON_FULL);
        expect(harness.dimension.stateAt(origin, 'cauldron_liquid')).toBe('water');
        expect(harness.dimension.drops).toEqual([]);
    });

    it('fills a lava cauldron from a lava bucket and empties it back into one', () => {
        const harness = emptyCauldron();

        harness.interact(origin, { itemStack: heldItem('minecraft:lava_bucket') });

        expect(harness.dimension.stateAt(origin, 'cauldron_liquid')).toBe('lava');

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:bucket') })).toEqual({
            consumed: true,
            heldItemBecomes: 'minecraft:lava_bucket'
        });

        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(0);
        expect(harness.dimension.drops).toEqual([]);
    });

    it('refuses an empty bucket against a cauldron that is not full', () => {
        const harness = emptyCauldron();
        harness.dimension.set(origin, 'minecraft:cauldron', { fill_level: 4, cauldron_liquid: 'water' });

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:bucket') })).toBeUndefined();
        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(4);
    });

    it('moves two levels per bottle in each direction', () => {
        const harness = emptyCauldron();

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:potion') })).toEqual({
            consumed: true,
            heldItemBecomes: 'minecraft:glass_bottle'
        });

        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(CAULDRON_BOTTLE_LEVELS);

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:glass_bottle') })).toEqual({
            consumed: true,
            heldItemBecomes: 'minecraft:potion'
        });

        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(0);
        expect(harness.dimension.drops).toEqual([]);
    });

    it('fills to the level the block mapping gives each Java water cauldron level', () => {
        // Regression for #4008: a bottle's level and a stalactite drip's, which goes through the
        // mapping, must land on one spelling of each Java level.
        const harness = emptyCauldron();
        for (const level of ['1', '2', '3']) {
            harness.interact(origin, { itemStack: heldItem('minecraft:potion') });
            const poured = {
                fill_level: Number(harness.dimension.stateAt(origin, 'fill_level')),
                cauldron_liquid: 'water'
            };

            const mapped = javaBlockStateToBedrock('minecraft:water_cauldron', { level });
            expect(mapped.kind === 'mapped' ? mapped.bedrock.states : undefined).toEqual(poured);
            expect(bedrockBlockStateToJava('minecraft:cauldron', poured)).toEqual({
                kind: 'mapped',
                java: { name: 'minecraft:water_cauldron', properties: { level } }
            });
        }
    });

    it('refuses a brewed potion, which is not water', () => {
        const harness = emptyCauldron();
        const healing = heldItem('minecraft:potion', {
            'minecraft:potion_contents': { potion: 'minecraft:healing' }
        });

        expect(harness.interact(origin, { itemStack: healing })).toBeUndefined();
        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(0);
    });

    it('refuses a bottle against lava', () => {
        const harness = emptyCauldron('lava');
        harness.dimension.set(origin, 'minecraft:cauldron', { fill_level: CAULDRON_FULL, cauldron_liquid: 'lava' });

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:glass_bottle') })).toBeUndefined();
        expect(harness.dimension.stateAt(origin, 'fill_level')).toBe(CAULDRON_FULL);
    });

    it('leaves a bare hand to the next handler', () => {
        expect(emptyCauldron().interact(origin)).toBeUndefined();
    });
});

describe('utilityFamily: grindstone', () => {
    it('stays where it stood once the floor goes, as Java keeps it', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:grindstone');
        const at = { x: 0, y: 1, z: 0 };
        harness.dimension.set(at, 'minecraft:grindstone', { attachment: 'standing', direction: 0 });

        harness.neighborChanged(at, 'down');

        expect(harness.dimension.identifierAt(at)).toBe('minecraft:grindstone');
    });
});

describe('utilityFamily: sponge', () => {
    it('soaks up water within six steps and becomes wet', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:sponge');
        harness.dimension.set({ x: 1, y: 4, z: 0 }, 'minecraft:water');
        harness.dimension.set({ x: 3, y: 4, z: 0 }, 'minecraft:water');
        harness.dimension.set({ x: 0, y: 4, z: 0 }, 'minecraft:sponge');

        harness.place({ x: 0, y: 4, z: 0 });

        expect(harness.dimension.identifierAt({ x: 1, y: 4, z: 0 })).toBe('minecraft:air');
        expect(harness.dimension.identifierAt({ x: 0, y: 4, z: 0 })).toBe('minecraft:wet_sponge');
    });

    it('stays dry with no water in reach', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:sponge');
        harness.dimension.set({ x: 0, y: 4, z: 0 }, 'minecraft:sponge');

        harness.place({ x: 0, y: 4, z: 0 });

        expect(harness.dimension.identifierAt({ x: 0, y: 4, z: 0 })).toBe('minecraft:sponge');
    });
});

describe('composterFamily', () => {
    it('fills a layer per use and gives bone meal when it is full', () => {
        const harness = bindFamily(composterFamily, 'minecraft:composter');
        harness.dimension.set(origin, 'minecraft:composter', { composter_fill_level: 0 });

        const wheat = heldItem('minecraft:wheat', {
            'minecraft:compostable': { layers: 'minecraft:compostable/always_add_one' }
        });
        for (let use = 0; use <= COMPOSTER_FULL; use += 1) harness.interact(origin, { itemStack: wheat });

        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(COMPOSTER_FULL + 1);

        harness.interact(origin);

        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(0);
        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:bone_meal']);
    });

    it('refuses an item that is not compostable and rolls the chance of one that is', () => {
        const harness = bindFamily(composterFamily, 'minecraft:composter');
        harness.dimension.set(origin, 'minecraft:composter', { composter_fill_level: 1 });

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:stone') })).toBeUndefined();
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(1);

        const seeds = heldItem('minecraft:wheat_seeds', {
            'minecraft:compostable': { layers: 'minecraft:compostable/low' }
        });
        harness.dimension.queueRandom(0.99);
        harness.interact(origin, { itemStack: seeds });
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(1);

        harness.dimension.queueRandom(0.1);
        harness.interact(origin, { itemStack: seeds });
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(2);
    });

    it("rolls each of Java's compostable chances, read from its context_int_provider", () => {
        const harness = bindFamily(composterFamily, 'minecraft:composter');
        harness.dimension.set(origin, 'minecraft:composter', { composter_fill_level: 1 });
        const holding = (layers: string) => heldItem('minecraft:wheat', { 'minecraft:compostable': { layers } });

        // Java's medium is 65 of 100, so a roll of 0.6 lands and 0.7 does not.
        harness.dimension.queueRandom(0.6);
        harness.interact(origin, { itemStack: holding('minecraft:compostable/medium') });
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(2);
        harness.dimension.queueRandom(0.7);
        harness.interact(origin, { itemStack: holding('minecraft:compostable/medium') });
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(2);

        // medium_high is 85 of 100.
        harness.dimension.queueRandom(0.8);
        harness.interact(origin, { itemStack: holding('minecraft:compostable/medium_high') });
        expect(harness.dimension.stateAt(origin, 'composter_fill_level')).toBe(3);
    });
});

describe('flowerPotFamily', () => {
    it("hands the player the plant it holds rather than dropping it, as Java's FlowerPotBlock does", () => {
        const harness = bindFamily(flowerPotFamily, 'minecraft:flower_pot');
        harness.dimension.set(origin, 'minecraft:flower_pot', { update_bit: false });
        harness.dimension.setBlockData(origin, { capacity: 1, items: [{ identifier: 'minecraft:poppy', count: 1 }] });

        expect(harness.interact(origin)).toEqual({
            consumed: true,
            givesItem: { identifier: 'minecraft:poppy', count: 1 }
        });
        expect(harness.dimension.drops).toEqual([]);
        expect(harness.interact(origin)).toBeUndefined();
    });

    it('leaves the emptied pot reading as empty', () => {
        // `update_bit` is the pot's contents flag, and false is an empty pot. Setting it
        // here, which is what this used to do, put a flower_pot[update_bit=1] on the wire
        // claiming contents the player had just taken out.
        const harness = bindFamily(flowerPotFamily, 'minecraft:flower_pot');
        harness.dimension.set(origin, 'minecraft:flower_pot', { update_bit: false });
        harness.dimension.setBlockData(origin, { capacity: 1, items: [{ identifier: 'minecraft:poppy', count: 1 }] });

        harness.interact(origin);

        expect(harness.dimension.stateAt(origin, 'update_bit')).toBe(false);
        expect(harness.dimension.getBlockData(origin)?.items).toEqual([undefined]);
    });

    it('clears a pot that arrived with the contents flag already set', () => {
        const harness = bindFamily(flowerPotFamily, 'minecraft:flower_pot');
        harness.dimension.set(origin, 'minecraft:flower_pot', { update_bit: true });
        harness.dimension.setBlockData(origin, { capacity: 1, items: [{ identifier: 'minecraft:poppy', count: 1 }] });

        harness.interact(origin);

        expect(harness.dimension.stateAt(origin, 'update_bit')).toBe(false);
    });
});

describe('beaconLevels', () => {
    it('counts the complete pyramid layers under a beacon', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:beacon');
        const beacon = { x: 0, y: 4, z: 0 };
        harness.dimension.fill({ x: -1, y: 3, z: -1 }, { x: 1, y: 3, z: 1 }, 'minecraft:iron_block');
        harness.dimension.set(beacon, 'minecraft:beacon');

        expect(beaconLevels(harness.dimension, beacon)).toBe(1);

        harness.dimension.fill({ x: -2, y: 2, z: -2 }, { x: 2, y: 2, z: 2 }, 'minecraft:diamond_block');

        expect(beaconLevels(harness.dimension, beacon)).toBe(2);

        harness.place(beacon);

        expect(harness.dimension.getBlockData(beacon)).toEqual({ levels: 2 });
    });
});

describe('utilityFamily', () => {
    it('falls when it is an anvil and makes its landing sound', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:anvil');
        const anvil = { x: 0, y: 3, z: 0 };
        harness.dimension.set(origin, 'minecraft:stone');
        harness.dimension.set(anvil, 'minecraft:anvil', { 'minecraft:cardinal_direction': 'south' });

        harness.place(anvil);
        harness.tick(anvil);

        expect(harness.dimension.identifierAt({ x: 0, y: 2, z: 0 })).toBe('minecraft:anvil');

        harness.fallOn({ x: 0, y: 2, z: 0 }, 4);

        expect(harness.dimension.sounds.map((entry) => entry.name)).toEqual(['random.anvil_land']);
    });

    it('runs the spawner timer and spawns what its block entity names', () => {
        const harness = bindFamily(utilityFamily, 'minecraft:mob_spawner');
        harness.dimension.set(origin, 'minecraft:mob_spawner');
        harness.dimension.setBlockData(origin, { entity: 'minecraft:zombie' });

        harness.tick(origin);

        expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual(['minecraft:zombie']);
        expect(harness.dimension.scheduled).toHaveLength(1);
    });
});

describe('campfire placement', () => {
    it("puts out a campfire placed into water and keeps the placer's facing, as Java's CampfireBlock does", () => {
        const at = { x: 0, y: 1, z: 0 };
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(at, 'minecraft:campfire', {
            extinguished: false,
            'minecraft:cardinal_direction': 'south'
        });

        // Yaw 90 looks west.
        harness.place(at, {
            previous: { identifier: 'minecraft:water', states: { liquid_depth: 0 } },
            placedBy: { identifier: 'minecraft:player', position: { x: 0.5, y: 2, z: 0.5 }, yaw: 90, pitch: 0 }
        });

        expect(harness.dimension.stateAt(at, 'extinguished')).toBe(true);
        expect(harness.dimension.stateAt(at, 'minecraft:cardinal_direction')).toBe('west');
    });
});

describe('chestOpeningBlocked', () => {
    it("keeps a chest shut under a block that conducts redstone, as Java's ChestBlock does", () => {
        const harness = bindFamily(containerFamily, 'minecraft:chest');
        harness.dimension.set(origin, 'minecraft:chest', { 'minecraft:cardinal_direction': 'north' });
        // The server's world answers from Java's conductor table, where stone conducts.
        Object.assign(harness.dimension, {
            redstoneConductor: (position: typeof origin) =>
                harness.dimension.identifierAt(position) === 'minecraft:stone'
        });

        expect(chestOpeningBlocked(harness.dimension, harness.dimension.block(origin))).toBe(false);

        harness.dimension.set({ x: origin.x, y: origin.y + 1, z: origin.z }, 'minecraft:stone');
        expect(chestOpeningBlocked(harness.dimension, harness.dimension.block(origin))).toBe(true);
    });
});

describe('furnaceFamily: a projectile', () => {
    it("relights a campfire for a burning projectile that may change the world, as Java's CampfireBlock does", () => {
        const harness = bindFamily(furnaceFamily, 'minecraft:campfire');
        harness.dimension.set(origin, 'minecraft:campfire', { extinguished: true });

        harness.projectileHit(origin, { onFire: true, mayInteract: false });
        expect(harness.dimension.stateAt(origin, 'extinguished')).toBe(true);

        harness.projectileHit(origin, { onFire: true });
        expect(harness.dimension.stateAt(origin, 'extinguished')).toBe(false);
    });
});

describe('utilityFamily: magma', () => {
    /** A magma block whose world records each blow it deals, with an arrow as the one entity that is not living. */
    const magma = () => {
        const harness = bindFamily(utilityFamily, 'minecraft:magma');
        harness.dimension.set(origin, 'minecraft:magma');
        const blows: { entity: number; amount: number; damageType: string }[] = [];
        Object.assign(harness.dimension, {
            isLivingEntity: (identifier: string) => identifier !== 'minecraft:arrow',
            hurtEntity: (entity: number, amount: number, damageType: string) => {
                blows.push({ entity, amount, damageType });
                return true;
            }
        });
        return { harness, blows };
    };

    it('hurts a living entity standing on it, as MagmaBlock.stepOn does', () => {
        const { harness, blows } = magma();

        harness.stepOn(origin, { identifier: 'minecraft:zombie', entityId: '7', position: origin });
        expect(blows, 'walking into it').toEqual([]);

        harness.standOn(origin, { identifier: 'minecraft:zombie', entityId: '7', position: origin });
        expect(blows).toEqual([{ entity: 7, amount: MAGMA_DAMAGE, damageType: HOT_FLOOR }]);
    });

    it('spares a sneaking player and an entity that is not living', () => {
        const { harness, blows } = magma();

        harness.standOn(origin, { identifier: 'minecraft:player', entityId: '1', position: origin, sneaking: true });
        harness.standOn(origin, { identifier: 'minecraft:arrow', entityId: '2', position: origin });
        expect(blows).toEqual([]);

        harness.standOn(origin, { identifier: 'minecraft:player', entityId: '1', position: origin });
        expect(blows).toEqual([{ entity: 1, amount: MAGMA_DAMAGE, damageType: HOT_FLOOR }]);
    });
});
