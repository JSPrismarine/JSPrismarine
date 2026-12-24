import { describe, expect, it } from 'vitest';

import { facingDirectionOf } from '../geometry';
import { bindFamily, heldItem } from '../harness';
import { AIR } from '../identifiers';
import {
    bannerFamily,
    bedFamily,
    CAKE_BITES,
    cakeFamily,
    candleFamily,
    headFamily,
    lanternFamily,
    signFamily,
    torchFamily,
    torchSupport
} from './furniture';
import { signStateOf } from '../rules/sign';

const ground = { x: 0, y: 0, z: 0 };
const block = { x: 0, y: 1, z: 0 };

describe('signFamily', () => {
    // A standing sign at rotation 0 faces south, so a player south of it looks at the front.
    const front = { identifier: 'minecraft:player', position: { x: 0, y: 1, z: 3 } };
    const behind = { identifier: 'minecraft:player', position: { x: 0, y: 1, z: -3 } };
    const writtenSign = () => {
        const harness = bindFamily(signFamily, 'minecraft:standing_sign');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:standing_sign', { ground_sign_direction: 0 });
        harness.place(block);
        const written = { text: 'hello', color: 'black', glowing: false };
        harness.dimension.setBlockData(block, { sign: { waxed: false, front: written, back: written } });
        return harness;
    };
    const signOf = (harness: ReturnType<typeof writtenSign>) => signStateOf(harness.dimension.getBlockData(block));

    it("colors the face the player looks at with a dye, and spends it only on a change, as Java's DyeItem does", () => {
        const harness = writtenSign();

        expect(harness.interact(block, { player: front, itemStack: heldItem('minecraft:red_dye') })).toEqual({
            consumed: true,
            consumesHeldItem: true
        });
        expect(signOf(harness).front.color).toBe('red');
        expect(signOf(harness).back.color).toBe('black');
        expect(harness.interact(block, { player: front, itemStack: heldItem('minecraft:red_dye') })).toBe(true);

        harness.interact(block, { player: behind, itemStack: heldItem('minecraft:blue_dye') });
        expect(signOf(harness).back.color).toBe('blue');
    });

    it('makes a face glow with a glow ink sac and takes the glow away with an ink sac', () => {
        const harness = writtenSign();
        harness.interact(block, { player: front, itemStack: heldItem('minecraft:glow_ink_sac') });
        expect(signOf(harness).front.glowing).toBe(true);
        harness.interact(block, { player: front, itemStack: heldItem('minecraft:ink_sac') });
        expect(signOf(harness).front.glowing).toBe(false);
    });

    it('takes no dye on a blank face, and nothing at all once honeycomb waxes it', () => {
        const blank = bindFamily(signFamily, 'minecraft:standing_sign');
        blank.dimension.set(block, 'minecraft:standing_sign', { ground_sign_direction: 0 });
        blank.place(block);
        expect(blank.interact(block, { player: front, itemStack: heldItem('minecraft:red_dye') })).toBe(true);

        const harness = writtenSign();
        expect(harness.interact(block, { player: front, itemStack: heldItem('minecraft:honeycomb') })).toEqual({
            consumed: true,
            consumesHeldItem: true
        });
        expect(signOf(harness).waxed).toBe(true);
        harness.interact(block, { player: front, itemStack: heldItem('minecraft:red_dye') });
        expect(signOf(harness).front.color).toBe('black');
        expect(harness.dimension.sounds.map((sound) => sound.name)).toContain('block.sign.waxed_interact_fail');
    });

    it('keeps a ceiling hanging sign under the block it hangs from when a side changes', () => {
        const harness = bindFamily(signFamily, 'minecraft:oak_hanging_sign');
        harness.dimension.set({ ...block, y: block.y + 1 }, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:oak_hanging_sign', {
            hanging: 1,
            attached_bit: 0,
            facing_direction: facingDirectionOf('south'),
            ground_sign_direction: 0
        });

        harness.neighborChanged(block, 'north');
        expect(harness.dimension.identifierAt(block)).toBe('minecraft:oak_hanging_sign');

        harness.dimension.set({ ...block, y: block.y + 1 }, AIR);
        harness.neighborChanged(block, 'up');
        expect(harness.dimension.identifierAt(block)).toBe(AIR);
    });

    it('pops a wall sign whose backing block goes', () => {
        const harness = bindFamily(signFamily, 'minecraft:wall_sign');
        harness.dimension.set(block, 'minecraft:wall_sign', { facing_direction: facingDirectionOf('south') });

        harness.neighborChanged(block, 'north');

        expect(harness.dimension.identifierAt(block)).toBe(AIR);
    });
});

describe('bannerFamily and headFamily', () => {
    it('pop when the block under them goes', () => {
        const banner = bindFamily(bannerFamily, 'minecraft:standing_banner');
        banner.dimension.set(block, 'minecraft:standing_banner', { ground_sign_direction: 0 });

        banner.neighborChanged(block, 'down');

        expect(banner.dimension.identifierAt(block)).toBe(AIR);

        const head = bindFamily(headFamily, 'minecraft:skeleton_skull');
        head.dimension.set(block, 'minecraft:skeleton_skull', { facing_direction: facingDirectionOf('up') });

        head.neighborChanged(block, 'down');

        expect(head.dimension.identifierAt(block)).toBe(AIR);
    });
});

describe('headFamily rotation', () => {
    it('turns a standing head toward its placer, in degrees, and leaves a wall head at 0', () => {
        const head = bindFamily(headFamily, 'minecraft:skeleton_skull');
        head.dimension.set(block, 'minecraft:skeleton_skull', { facing_direction: facingDirectionOf('up') });
        head.place(block, { placedBy: { identifier: 'minecraft:player', position: block, yaw: 90 } });
        // Looking west, the head turns east: Java's segment 12 of 16.
        expect(head.dimension.getBlockData(block)).toEqual({ rotation: 270 });

        head.dimension.set(block, 'minecraft:skeleton_skull', { facing_direction: facingDirectionOf('north') });
        head.place(block, { placedBy: { identifier: 'minecraft:player', position: block, yaw: 90 } });
        expect(head.dimension.getBlockData(block)).toEqual({ rotation: 0 });
    });
});

describe('bedFamily', () => {
    it('places the head half away from the player', () => {
        const harness = bindFamily(bedFamily, 'minecraft:bed');
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:bed', { head_piece_bit: false, occupied_bit: false, direction: 0 });

        harness.place(block, { placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 1, z: -4 } } });

        expect(harness.dimension.identifierAt({ x: 0, y: 1, z: 1 })).toBe('minecraft:bed');
        expect(harness.dimension.stateAt({ x: 0, y: 1, z: 1 }, 'head_piece_bit')).toBe(true);
    });

    it('breaks a half whose other half, the way the bed faces, is gone', () => {
        // Bedrock's direction 2 is Java's north, so the head lies north of the foot.
        const harness = bindFamily(bedFamily, 'minecraft:bed');
        const head = { x: 0, y: 1, z: -1 };
        harness.dimension.set(ground, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:bed', { head_piece_bit: false, occupied_bit: false, direction: 2 });
        harness.dimension.set(head, 'minecraft:bed', { head_piece_bit: true, occupied_bit: false, direction: 2 });

        harness.neighborChanged(block, 'north');
        expect(harness.dimension.identifierAt(block)).toBe('minecraft:bed');

        harness.dimension.set(head, AIR);
        harness.neighborChanged(block, 'north');
        expect(harness.dimension.identifierAt(block)).toBe(AIR);
    });

    it('leaves a click on the bed to the server, which lays the sleeper down and knows the dimension', () => {
        const harness = bindFamily(bedFamily, 'minecraft:bed', { dimension: 'minecraft:nether' });
        harness.dimension.set(block, 'minecraft:bed', { direction: 0, head_piece_bit: false, occupied_bit: false });

        expect(harness.interact(block)).toBeUndefined();
        expect(harness.dimension.stateAt(block, 'occupied_bit')).toBe(false);
        expect(harness.dimension.entities).toEqual([]);
    });
});

describe('cakeFamily', () => {
    it('takes a bite per use and disappears after the last one', () => {
        const harness = bindFamily(cakeFamily, 'minecraft:cake');
        harness.dimension.set(block, 'minecraft:cake', { bite_counter: 0 });

        for (let bite = 0; bite < CAKE_BITES; bite += 1) harness.interact(block);

        expect(harness.dimension.stateAt(block, 'bite_counter')).toBe(CAKE_BITES);

        harness.interact(block);

        expect(harness.dimension.identifierAt(block)).toBe(AIR);
    });
});

describe('candleFamily', () => {
    it('lights to flint and steel, snuffs by hand, and goes out in water', () => {
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set({ ...block, y: block.y - 1 }, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:candle', { candles: 0, lit: false });

        expect(harness.interact(block)).toBeUndefined();
        expect(harness.dimension.stateAt(block, 'lit')).toBe(false);

        harness.interact(block, { itemStack: heldItem('minecraft:flint_and_steel') });

        expect(harness.dimension.stateAt(block, 'lit')).toBe(true);

        harness.interact(block);

        expect(harness.dimension.stateAt(block, 'lit')).toBe(false);

        harness.interact(block, { itemStack: heldItem('minecraft:fire_charge') });
        harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:water');
        harness.neighborChanged(block, 'up');

        expect(harness.dimension.stateAt(block, 'lit')).toBe(false);
    });

    it("stays with nothing underneath, since Java's CandleBlock.updateShape never asks canSurvive", () => {
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set(block, 'minecraft:candle', { candles: 0, lit: false });

        harness.neighborChanged(block, 'down');

        expect(harness.dimension.identifierAt(block)).toBe('minecraft:candle');
    });

    it("pops a candle cake with nothing underneath, as Java's CandleCakeBlock.updateShape does", () => {
        const harness = bindFamily(candleFamily, 'minecraft:candle_cake');
        harness.dimension.set(block, 'minecraft:candle_cake', { lit: false });

        harness.neighborChanged(block, 'down');

        expect(harness.dimension.identifierAt(block)).toBe('minecraft:air');
    });

    it('leaves an unlit candle alone for the item that would stack another on it', () => {
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set(block, 'minecraft:candle', { candles: 1, lit: false });

        expect(harness.interact(block, { itemStack: heldItem('minecraft:candle') })).toBeUndefined();
        expect(harness.dimension.stateAt(block, 'lit')).toBe(false);
    });

    it('drops one candle per candle in the block', () => {
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set(block, 'minecraft:candle', { candles: 2, lit: false });

        harness.breakBlock(block);

        expect(harness.dimension.drops.map((entry) => entry.drop.count)).toEqual([3]);
    });
});

describe('torchFamily', () => {
    it('names the face its support is on', () => {
        expect(torchSupport('top')).toBe('down');
        expect(torchSupport('west')).toBe('west');
        expect(torchSupport('unknown')).toBe('down');
    });

    it('pops when the block it stands on goes', () => {
        const harness = bindFamily(torchFamily, 'minecraft:torch');
        harness.dimension.set(block, 'minecraft:torch', { torch_facing_direction: 'top' });

        harness.neighborChanged(block, 'down');

        expect(harness.dimension.identifierAt(block)).toBe(AIR);
    });

    it('stays on a wall it is stuck to', () => {
        const harness = bindFamily(torchFamily, 'minecraft:torch');
        harness.dimension.set({ x: -1, y: 1, z: 0 }, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:torch', { torch_facing_direction: 'west' });

        harness.neighborChanged(block, 'down');

        expect(harness.dimension.identifierAt(block)).toBe('minecraft:torch');
    });
});

describe('lanternFamily', () => {
    it('checks above when it hangs and below when it stands', () => {
        const hanging = bindFamily(lanternFamily, 'minecraft:lantern');
        hanging.dimension.set(block, 'minecraft:lantern', { hanging: true });
        hanging.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');

        hanging.neighborChanged(block, 'down');

        expect(hanging.dimension.identifierAt(block)).toBe('minecraft:lantern');

        const standing = bindFamily(lanternFamily, 'minecraft:lantern');
        standing.dimension.set(block, 'minecraft:lantern', { hanging: false });

        standing.neighborChanged(block, 'down');

        expect(standing.dimension.identifierAt(block)).toBe(AIR);
    });

    it('hangs for a placer looking up at a block above, and stands otherwise', () => {
        const lookingUp = { identifier: 'minecraft:player', position: { x: 0, y: 0, z: 0 }, pitch: -60 };
        const lookingDown = { ...lookingUp, pitch: 60 };
        const ceiling = { x: 0, y: 2, z: 0 };
        const floor = { x: 0, y: 0, z: 0 };

        const hanging = bindFamily(lanternFamily, 'minecraft:lantern');
        hanging.dimension.set(ceiling, 'minecraft:stone');
        hanging.dimension.set(floor, 'minecraft:stone');
        hanging.dimension.set(block, 'minecraft:lantern', { hanging: false });
        hanging.place(block, { placedBy: lookingUp, face: 'down' });
        expect(hanging.block(block).states['hanging']).toBe(true);

        const standing = bindFamily(lanternFamily, 'minecraft:lantern');
        standing.dimension.set(ceiling, 'minecraft:stone');
        standing.dimension.set(floor, 'minecraft:stone');
        standing.dimension.set(block, 'minecraft:lantern', { hanging: true });
        standing.place(block, { placedBy: lookingDown, face: 'up' });
        expect(standing.block(block).states['hanging']).toBe(false);

        const onlyAbove = bindFamily(lanternFamily, 'minecraft:lantern');
        onlyAbove.dimension.set(ceiling, 'minecraft:stone');
        onlyAbove.dimension.set(block, 'minecraft:lantern', { hanging: false });
        onlyAbove.place(block, { placedBy: lookingDown, face: 'north' });
        expect(onlyAbove.block(block).states['hanging']).toBe(true);
    });

    it('goes by the look alone when it replaced the clicked block', () => {
        // Java's `getNearestLookingDirections` leaves the clicked face out of the order when the
        // placement replaced the clicked block, so a level look into short grass clicked on its
        // underside tries the block below first (#3787).
        const level = { identifier: 'minecraft:player', position: { x: 0, y: 1, z: 0 }, pitch: 0 };
        const placed = (replacingClicked: boolean) => {
            const harness = bindFamily(lanternFamily, 'minecraft:lantern');
            harness.dimension.set({ x: 0, y: 2, z: 0 }, 'minecraft:stone');
            harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
            harness.dimension.set(block, 'minecraft:lantern', { hanging: false });
            harness.place(block, { placedBy: level, face: 'down', replacingClicked });
            return harness.block(block).states['hanging'];
        };

        expect(placed(true)).toBe(false);
        expect(placed(false)).toBe(true);
    });

    it('refuses a placement with nothing above or below to hold it', () => {
        const harness = bindFamily(lanternFamily, 'minecraft:lantern');
        harness.dimension.set(block, 'minecraft:lantern', { hanging: false });
        expect(harness.beforePlace(block, 'north')).toBe(true);

        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        expect(harness.beforePlace(block, 'up')).toBe(false);
    });

    it('lets a sea lantern be placed in thin air, which needs no support in Java', () => {
        // A sea lantern's name matches 'lantern' but it has no `hanging` state and is a plain
        // block in Java, so the family must not refuse its placement or pop it for want of support.
        const harness = bindFamily(lanternFamily, 'minecraft:sea_lantern');
        harness.dimension.set(block, 'minecraft:sea_lantern');
        expect(harness.beforePlace(block, 'north')).toBe(false);

        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        expect(harness.beforePlace(block, 'up')).toBe(false);
    });

    it('keeps a sea lantern when the block below it goes', () => {
        const harness = bindFamily(lanternFamily, 'minecraft:sea_lantern');
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:stone');
        harness.dimension.set(block, 'minecraft:sea_lantern');

        harness.neighborChanged(block, 'down');

        expect(harness.dimension.identifierAt(block)).toBe('minecraft:sea_lantern');
    });

    it('oxidizes a copper lantern', () => {
        const harness = bindFamily(lanternFamily, 'minecraft:copper_lantern');
        harness.dimension.set(block, 'minecraft:copper_lantern', { hanging: false });
        harness.dimension.queueRandom(0);

        harness.randomTick(block);

        expect(harness.dimension.identifierAt(block)).toBe('minecraft:exposed_copper_lantern');
    });

    it('waxes a copper lantern with honeycomb and scrapes it back with an axe', () => {
        const harness = bindFamily(lanternFamily, 'minecraft:exposed_copper_lantern');
        harness.dimension.set(block, 'minecraft:exposed_copper_lantern', { hanging: false });

        expect(harness.interact(block, { itemStack: heldItem('minecraft:honeycomb') })).toBe(true);
        expect(harness.dimension.identifierAt(block)).toBe('minecraft:waxed_exposed_copper_lantern');

        harness.dimension.set(block, 'minecraft:waxed_exposed_copper_lantern', { hanging: false });

        expect(harness.interact(block, { itemStack: heldItem('minecraft:stone_axe') })).toBe(true);
        expect(harness.dimension.identifierAt(block)).toBe('minecraft:exposed_copper_lantern');
    });

    it('leaves a lantern that is not copper to the next handler', () => {
        const harness = bindFamily(lanternFamily, 'minecraft:lantern');
        harness.dimension.set(block, 'minecraft:lantern', { hanging: false });

        expect(harness.interact(block, { itemStack: heldItem('minecraft:honeycomb') })).toBeUndefined();
        expect(harness.dimension.identifierAt(block)).toBe('minecraft:lantern');
    });
});

describe('candleFamily: a wind burst', () => {
    it("puts a lit candle out and leaves an unlit one, as Java's AbstractCandleBlock.onExplosionHit does", () => {
        const position = { x: 0, y: 1, z: 0 };
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set(position, 'minecraft:candle', { candles: 1, lit: true });

        harness.explosionHit(position);
        expect(harness.dimension.stateAt(position, 'lit')).toBe(false);

        harness.explosionHit(position);
        expect(harness.dimension.stateAt(position, 'lit')).toBe(false);
    });
});

describe('candleFamily: a projectile', () => {
    it("lights to a burning projectile and nothing else, as Java's AbstractCandleBlock.onProjectileHit does", () => {
        const position = { x: 0, y: 1, z: 0 };
        const harness = bindFamily(candleFamily, 'minecraft:candle');
        harness.dimension.set(position, 'minecraft:candle', { candles: 0, lit: false });

        harness.projectileHit(position);
        expect(harness.dimension.stateAt(position, 'lit')).toBe(false);

        harness.projectileHit(position, { onFire: true });
        expect(harness.dimension.stateAt(position, 'lit')).toBe(true);
    });
});
