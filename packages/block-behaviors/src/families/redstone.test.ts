import { describe, expect, it } from 'vitest';

import type { BlockStateValue, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStates, javaBlockStateToBedrock } from '@jsprismarine/mapping';

import { facingDirectionOf } from '../geometry';
import { bindFamily, heldItem } from '../harness';
import { AIR } from '../identifiers';
import { MAX_STACK_SIZE } from '../rules/container';
import { comparatorInput } from '../rules/diode';
import { BUTTON_PRESS_TICKS, OBSERVER_PULSE_TICKS } from '../rules/redstone';
import { javaStateOf } from '../state';
import { buttonFamily, pressurePlateFamily, railFamily, redstoneFamily, TNT_FUSE_TICKS } from './redstone';

const origin = { x: 0, y: 0, z: 0 };
const below = (at: { x: number; y: number; z: number }) => ({ ...at, y: at.y - 1 });

/** A Java rail with a shape, as the identifier and states Bedrock's palette spells it. */
const bedrockRail = (name: string, shape: string): [string, Record<string, BlockStateValue>] => {
    const mapped = javaBlockStateToBedrock(name, { shape, waterlogged: 'false' });
    if (mapped.kind !== 'mapped') throw new Error(`${name} has no Bedrock state`);
    return [mapped.bedrock.name, { ...mapped.bedrock.states }];
};

const javaShapeAt = (block: HookBlock): string | undefined => javaStateOf(block)?.properties['shape'];
const pistonFacingDirection = (identifier: string) => {
    const facingDirection = bedrockBlockStates(identifier, { facing_direction: 'east' }).facing_direction;
    if (facingDirection === undefined) throw new Error(`No east facing direction for ${identifier}`);
    return facingDirection;
};
const PISTON_EAST = pistonFacingDirection('minecraft:piston');
const STICKY_PISTON_EAST = pistonFacingDirection('minecraft:sticky_piston');

describe('redstoneFamily: tnt', () => {
    it('primes to flint and steel and ignores a bare hand', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:tnt');
        harness.dimension.set(origin, 'minecraft:tnt', { explode_bit: false });

        expect(harness.interact(origin)).toBeUndefined();
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:tnt');

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:flint_and_steel') })).toBe(true);

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual(['minecraft:tnt']);
        expect(harness.dimension.entities.at(-1)?.data?.['fuse']).toBe(TNT_FUSE_TICKS);
        // On the middle of the block's floor, where Java's `TntBlock.prime` puts it.
        expect(harness.dimension.entities.at(-1)?.position).toEqual({ x: 0.5, y: 0, z: 0.5 });
    });
});

describe('redstoneFamily: a comparator', () => {
    it("pops with nothing below it, as Java's DiodeBlock.canSurvive asks", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_comparator');
        const at = { x: 0, y: 1, z: 0 };
        harness.dimension.set(at, 'minecraft:unpowered_comparator');

        harness.neighborChanged(at, 'down');

        expect(harness.dimension.identifierAt(at)).toBe('minecraft:air');
    });
});

describe('a wind burst', () => {
    it("presses a button that is up and leaves one that is down, as Java's ButtonBlock.onExplosionHit does", () => {
        const harness = bindFamily(buttonFamily, 'minecraft:oak_button');
        harness.dimension.set(origin, 'minecraft:oak_button', { button_pressed_bit: false, facing_direction: 1 });

        harness.explosionHit(origin);

        expect(harness.dimension.stateAt(origin, 'button_pressed_bit')).toBe(true);
        expect(harness.dimension.scheduled.map((entry) => entry.position)).toEqual([origin]);
        harness.explosionHit(origin);
        expect(harness.dimension.scheduled).toHaveLength(1);
    });

    it('pulls a lever either way', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lever');
        harness.dimension.set(origin, 'minecraft:lever', { open_bit: false, lever_direction: 'up_north_south' });

        harness.explosionHit(origin);
        expect(harness.dimension.stateAt(origin, 'open_bit')).toBe(true);
        harness.explosionHit(origin);
        expect(harness.dimension.stateAt(origin, 'open_bit')).toBe(false);
    });
});

describe('redstoneFamily: a tripwire', () => {
    it("connects to the tripwire that arrives beside it and lets go when it leaves, as Java's updateShape does", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:trip_wire');
        const at = { x: 0, y: 1, z: 0 };
        const north = { x: 0, y: 1, z: -1 };
        const java = javaBlockStateToBedrock('minecraft:tripwire', {});
        const wire = java.kind === 'mapped' ? java.bedrock.states : {};
        harness.dimension.set(at, 'minecraft:trip_wire', wire);
        harness.dimension.set(north, 'minecraft:trip_wire', wire);

        harness.neighborChanged(at, 'north');
        expect(harness.dimension.stateAt(at, 'minecraft:connection_north')).toBe(1);

        harness.dimension.set(north, AIR);
        harness.neighborChanged(at, 'north');
        expect(harness.dimension.stateAt(at, 'minecraft:connection_north')).toBe(0);
    });
});

describe('redstoneFamily: a tripwire hook', () => {
    it('pops without the wall behind the way it faces', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:tripwire_hook');
        const hook = { x: 0, y: 1, z: 0 };
        // Facing north (2), it hangs on the block to its south.
        harness.dimension.set({ x: 0, y: 1, z: 1 }, 'minecraft:stone');
        harness.dimension.set(hook, 'minecraft:tripwire_hook', { direction: 2 });

        harness.neighborChanged(hook, 'south');
        expect(harness.dimension.identifierAt(hook)).toBe('minecraft:tripwire_hook');

        harness.dimension.set({ x: 0, y: 1, z: 1 }, 'minecraft:air');
        harness.neighborChanged(hook, 'south');
        expect(harness.dimension.identifierAt(hook)).toBe('minecraft:air');
    });
});

describe('redstoneFamily: a bell on a wall', () => {
    it('pops without the wall its direction faces', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:bell');
        const bell = { x: 0, y: 1, z: 0 };
        const wall = { x: 1, y: 1, z: 0 };
        // Direction 1 is east in a bell's compass order, so its wall is to the east.
        harness.dimension.set(wall, 'minecraft:stone');
        harness.dimension.set(bell, 'minecraft:bell', { attachment: 'side', direction: 1 });

        harness.neighborChanged(bell, 'east');
        expect(harness.dimension.identifierAt(bell)).toBe('minecraft:bell');

        harness.dimension.set(wall, 'minecraft:air');
        harness.neighborChanged(bell, 'east');
        expect(harness.dimension.identifierAt(bell)).toBe('minecraft:air');
    });
});

describe('redstoneFamily: a piston head', () => {
    it('is removed without the piston behind it', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:piston_arm_collision');
        const head = { x: 0, y: 1, z: 0 };
        // Facing up (1), its piston is below.
        harness.dimension.set(head, 'minecraft:piston_arm_collision', { facing_direction: 1 });

        harness.neighborChanged(head, 'down');

        expect(harness.dimension.identifierAt(head)).toBe('minecraft:air');
        expect(harness.dimension.drops).toEqual([]);
    });
});

describe('redstoneFamily: the bell', () => {
    it('rings for the entities around it when a player strikes it and when power reaches it', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:bell');
        harness.dimension.set(origin, 'minecraft:bell');

        expect(harness.interact(origin)).toBe(true);
        expect(harness.dimension.bells).toEqual([origin]);

        harness.redstone(origin, 15);
        expect(harness.dimension.bells).toEqual([origin, origin]);
        harness.redstone(origin, 0);
        expect(harness.dimension.bells).toHaveLength(2);
    });
});

describe('redstoneFamily: pistons', () => {
    it('pushes the run in front and puts its head down', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:piston');
        harness.dimension.set(origin, 'minecraft:piston', { facing_direction: PISTON_EAST });
        harness.dimension.set({ x: 1, y: 0, z: 0 }, 'minecraft:stone');

        harness.redstone(origin, 15);

        expect(harness.dimension.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:piston_arm_collision');
        expect(harness.dimension.identifierAt({ x: 2, y: 0, z: 0 })).toBe('minecraft:stone');
        expect(harness.dimension.getBlockData(origin)?.pistonArm).toEqual({
            progress: 1,
            lastProgress: 1,
            state: 2,
            newState: 2,
            sticky: false
        });
    });

    it('refuses to push an immovable block and leaves everything in place', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:piston');
        harness.dimension.defineProperties('minecraft:obsidian', { pushReaction: 'immovable' });
        harness.dimension.set(origin, 'minecraft:piston', { facing_direction: PISTON_EAST });
        harness.dimension.set({ x: 1, y: 0, z: 0 }, 'minecraft:obsidian');

        harness.redstone(origin, 15);

        expect(harness.dimension.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:obsidian');
    });

    it('pulls the block back when a sticky piston retracts', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:sticky_piston');
        harness.dimension.set(origin, 'minecraft:sticky_piston', { facing_direction: STICKY_PISTON_EAST });
        harness.dimension.set({ x: 1, y: 0, z: 0 }, 'minecraft:sticky_piston_arm_collision');
        harness.dimension.set({ x: 2, y: 0, z: 0 }, 'minecraft:stone');

        harness.redstone(origin, 0);

        expect(harness.dimension.identifierAt({ x: 1, y: 0, z: 0 })).toBe('minecraft:stone');
        expect(harness.dimension.identifierAt({ x: 2, y: 0, z: 0 })).toBe(AIR);
        expect(harness.dimension.getBlockData(origin)?.pistonArm).toEqual({
            progress: 0,
            lastProgress: 0,
            state: 0,
            newState: 0,
            sticky: true
        });
    });
});

describe('redstoneFamily: the lamp', () => {
    it('stays lit for four ticks after power goes, then goes dark', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lit_redstone_lamp');
        harness.dimension.set(origin, 'minecraft:lit_redstone_lamp');

        harness.redstone(origin, 0);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:lit_redstone_lamp');
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: 4 }]);

        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:redstone_lamp');
    });

    it('stays lit when power came back before the tick', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lit_redstone_lamp');
        harness.dimension.set(origin, 'minecraft:lit_redstone_lamp');
        harness.dimension.setPower(origin, 15);

        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:lit_redstone_lamp');
    });
});

describe('redstoneFamily: the observer', () => {
    it('pulses on the scheduled tick, then clears on the next scheduled tick', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:observer');
        harness.dimension.set(origin, 'minecraft:observer', {
            'minecraft:facing_direction': 'east',
            powered_bit: false
        });

        harness.neighborChanged(origin, 'east');

        expect(harness.dimension.stateAt(origin, 'powered_bit')).toBe(false);
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: OBSERVER_PULSE_TICKS }]);

        harness.tick(origin);

        expect(harness.dimension.stateAt(origin, 'powered_bit')).toBe(true);
        expect(harness.dimension.scheduled).toEqual([
            { position: origin, delay: OBSERVER_PULSE_TICKS },
            { position: origin, delay: OBSERVER_PULSE_TICKS }
        ]);

        harness.tick(origin);

        expect(harness.dimension.stateAt(origin, 'powered_bit')).toBe(false);
        expect(harness.dimension.notified).toContainEqual(origin);
    });

    it('ignores a change behind it', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:observer');
        harness.dimension.set(origin, 'minecraft:observer', {
            'minecraft:facing_direction': 'east',
            powered_bit: false
        });

        harness.neighborChanged(origin, 'west');

        expect(harness.dimension.stateAt(origin, 'powered_bit')).toBe(false);
    });
});

describe('redstoneFamily: redstone torches', () => {
    it('waits one redstone tick before inverting against a powered support', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_torch');
        const support = { x: 0, y: -1, z: 0 };
        harness.dimension.set(origin, 'minecraft:redstone_torch', { torch_facing_direction: 'top' });
        harness.dimension.set(support, 'minecraft:stone');
        harness.dimension.setPower(support, 15);

        harness.place(origin);

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: 2 }]);
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:redstone_torch');

        harness.tick(origin, 2);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:unlit_redstone_torch');
    });

    it('burns out after eight off transitions in sixty ticks and restarts later', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_torch');
        const support = { x: 0, y: -1, z: 0 };
        harness.dimension.set(origin, 'minecraft:redstone_torch', { torch_facing_direction: 'top' });
        harness.dimension.set(support, 'minecraft:stone');
        let tick = 1;

        for (let toggle = 0; toggle < 8; toggle += 1) {
            harness.dimension.setPower(support, 15);
            harness.neighborChanged(origin, 'down');
            harness.tick(origin, tick);
            tick += 1;
            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:unlit_redstone_torch');

            if (toggle === 7) continue;
            harness.dimension.setPower(support, 0);
            harness.neighborChanged(origin, 'down');
            harness.tick(origin, tick);
            tick += 1;
            expect(harness.dimension.identifierAt(origin)).toBe('minecraft:redstone_torch');
        }

        expect(harness.dimension.sounds).toContainEqual({
            position: origin,
            name: 'minecraft:block.redstone_torch.burnout',
            options: { volume: 0.5, pitch: 2.6 }
        });
        expect(harness.dimension.scheduled.at(-1)).toEqual({ position: origin, delay: 160 });
    });
});

describe('comparatorInput', () => {
    it('reads the fill level of the container behind it', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_comparator');
        harness.dimension.set(origin, 'minecraft:unpowered_comparator', {
            'minecraft:cardinal_direction': 'south',
            output_lit_bit: false,
            output_subtract_bit: false
        });
        // Java's `facing` names a comparator's input side, and the mapping keeps the word in
        // `minecraft:cardinal_direction`, so one facing south reads the block to its south.
        const behind = { x: 0, y: 0, z: 1 };
        harness.dimension.set(behind, 'minecraft:chest');
        harness.dimension.setBlockData(behind, {
            capacity: 27,
            items: new Array(27).fill({ identifier: 'minecraft:stone', count: MAX_STACK_SIZE })
        });

        expect(comparatorInput(harness.dimension, harness.block(origin))).toBe(15);
    });

    it('reads a counter state when the block behind has one', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_comparator');
        harness.dimension.set(origin, 'minecraft:unpowered_comparator', {
            'minecraft:cardinal_direction': 'south'
        });
        harness.dimension.set({ x: 0, y: 0, z: 1 }, 'minecraft:composter', { composter_fill_level: 4 });

        expect(comparatorInput(harness.dimension, harness.block(origin))).toBe(4);
    });

    it('lights the comparator on its scheduled tick', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_comparator');
        harness.dimension.set(origin, 'minecraft:unpowered_comparator', {
            'minecraft:cardinal_direction': 'south',
            output_lit_bit: false,
            output_subtract_bit: false
        });
        harness.dimension.set({ x: 0, y: 0, z: 1 }, 'minecraft:composter', { composter_fill_level: 4 });

        harness.tick(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:powered_comparator');
        expect(harness.dimension.getBlockData(origin)).toEqual({ signal: 4, comparatorOutput: 4 });
    });

    it('tells only the block in front, not its own neighbors, when only its output changes', () => {
        // Facing south, its input is to the south and it points north.
        const harness = bindFamily(redstoneFamily, 'minecraft:powered_comparator');
        harness.dimension.set(origin, 'minecraft:powered_comparator', {
            'minecraft:cardinal_direction': 'south',
            output_lit_bit: true,
            output_subtract_bit: false
        });
        harness.dimension.setBlockData(origin, { signal: 4, comparatorOutput: 4 });
        harness.dimension.set({ x: 0, y: 0, z: 1 }, 'minecraft:composter', { composter_fill_level: 5 });

        harness.tick(origin);

        const front = { x: 0, y: 0, z: -1 };
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:powered_comparator');
        expect(harness.dimension.notifiedOne).toEqual([{ position: front, from: origin }]);
        // An observer beside the comparator would hear a notice of the comparator's position.
        expect(harness.dimension.notified).toEqual([front]);
    });
});

describe('redstoneFamily: the rest of the components', () => {
    it('toggles a lever and tells its neighbors', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lever');
        harness.dimension.set(origin, 'minecraft:lever', { open_bit: false, lever_direction: 'north' });

        expect(harness.interact(origin)).toBe(true);
        expect(harness.dimension.stateAt(origin, 'open_bit')).toBe(true);
        expect(harness.dimension.notified).toContainEqual(origin);
    });

    it("clicks a lever for everyone, as Java's pull with no player does, higher as it powers", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lever');
        harness.dimension.set(origin, 'minecraft:lever', { open_bit: false, lever_direction: 'north' });
        const player = { identifier: 'minecraft:player', entityId: '5', position: origin };

        harness.interact(origin, { player });
        harness.interact(origin, { player });

        expect(harness.dimension.sounds).toEqual([
            { position: origin, name: 'minecraft:block.lever.click', options: { volume: 0.3, pitch: 0.6 } },
            { position: origin, name: 'minecraft:block.lever.click', options: { volume: 0.3, pitch: 0.5 } }
        ]);
    });

    it('tells the neighbors of the block a flipped lever hangs on', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:lever');
        harness.dimension.set(origin, 'minecraft:lever', { open_bit: false, lever_direction: 'north' });

        expect(harness.interact(origin)).toBe(true);

        // `north` hangs the lever on the block to its south.
        expect(harness.dimension.notified).toContainEqual({ x: origin.x, y: origin.y, z: origin.z + 1 });
    });

    it('faces a placed lectern toward the placer', () => {
        // Java's `LecternBlock.getStateForPlacement` opposes the placer's horizontal
        // direction, and the Geyser-derived table carries a lectern's Java `facing` into
        // Bedrock's `minecraft:cardinal_direction` unchanged. Nothing wrote the state, so
        // every placed lectern kept the palette default. This placer stands north of the
        // lectern looking south, so the lectern faces north.
        const harness = bindFamily(redstoneFamily, 'minecraft:lectern');
        harness.dimension.set(origin, 'minecraft:lectern', {
            powered_bit: false,
            'minecraft:cardinal_direction': 'south'
        });

        harness.place(origin, { placedBy: { identifier: 'minecraft:player', position: { x: 0, y: 0, z: -4 } } });

        expect(harness.dimension.stateAt(origin, 'minecraft:cardinal_direction')).toBe('north');
    });

    it('cycles a repeater delay through its four values', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_repeater');
        harness.dimension.set(origin, 'minecraft:unpowered_repeater', {
            repeater_delay: 3,
            'minecraft:cardinal_direction': 'south'
        });

        harness.interact(origin);

        expect(harness.dimension.stateAt(origin, 'repeater_delay')).toBe(0);
    });

    it('swaps a redstone lamp for its lit block', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_lamp');
        harness.dimension.set(origin, 'minecraft:redstone_lamp');

        harness.redstone(origin, 15);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:lit_redstone_lamp');
    });

    it('fades a wire one step per block', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_wire');
        harness.dimension.set({ x: 0, y: -1, z: 0 }, 'minecraft:stone');
        harness.dimension.set({ x: 1, y: -1, z: 0 }, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:redstone_wire', { redstone_signal: 0 });
        harness.dimension.set({ x: 1, y: 0, z: 0 }, 'minecraft:redstone_wire', { redstone_signal: 12 });

        harness.neighborChanged(origin, 'east');

        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(11);
    });

    it('pops when placed without a solid support', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_wire');
        harness.dimension.set(origin, 'minecraft:redstone_wire', { redstone_signal: 0 });

        harness.place(origin);

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });

    it('pops when its support is removed', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_wire');
        const support = { x: 0, y: -1, z: 0 };
        harness.dimension.set(support, 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:redstone_wire', { redstone_signal: 0 });
        harness.place(origin);

        harness.dimension.set(support, AIR);
        harness.neighborChanged(origin, 'down');

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });

    it('turns tnt into a primed entity', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:tnt');
        harness.dimension.set(origin, 'minecraft:tnt', { explode_bit: false });

        harness.redstone(origin, 15);

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual(['minecraft:tnt']);
    });

    it('debounces a dispenser on the triggered bit, and clicks four ticks later when it is empty', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:dispenser');
        harness.dimension.set(origin, 'minecraft:dispenser', {
            triggered_bit: false,
            facing_direction: facingDirectionOf('east')
        });

        harness.redstone(origin, 15);
        harness.redstone(origin, 15);

        // Power makes no sound of its own, as Java's `DispenserBlock.neighborChanged` does not.
        expect(harness.dimension.stateAt(origin, 'triggered_bit')).toBe(true);
        expect(harness.dimension.sounds).toEqual([]);
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: 4 }]);

        harness.tick(origin);
        expect(harness.dimension.sounds).toEqual([
            { position: origin, name: 'minecraft:block.dispenser.fail', options: { volume: 1, pitch: 1.2 } }
        ]);
    });
});

describe('buttonFamily', () => {
    it('presses, schedules the release and lets go on the tick', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:stone_button');
        harness.dimension.set(origin, 'minecraft:stone_button', {
            button_pressed_bit: false,
            facing_direction: facingDirectionOf('up')
        });

        expect(harness.interact(origin)).toBe(true);
        expect(harness.dimension.stateAt(origin, 'button_pressed_bit')).toBe(true);
        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: BUTTON_PRESS_TICKS.stone }]);

        harness.tick(origin);

        expect(harness.dimension.stateAt(origin, 'button_pressed_bit')).toBe(false);
        expect(harness.dimension.blockSounds.map(({ name }) => name)).toEqual(['button-click-on', 'button-click-off']);
    });

    it('names the player who pressed a button, and nobody for its release', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:stone_button');
        harness.dimension.set(origin, 'minecraft:stone_button', {
            button_pressed_bit: false,
            facing_direction: facingDirectionOf('up')
        });
        const player = { identifier: 'minecraft:player', entityId: '9', position: origin };

        harness.interact(origin, { player });
        harness.tick(origin);

        expect(harness.dimension.blockSounds.map(({ name, source }) => `${name} ${source ?? 'nobody'}`)).toEqual([
            'button-click-on 9',
            'button-click-off nobody'
        ]);
    });

    it('holds a wooden button down longer', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:oak_button');
        harness.dimension.set(origin, 'minecraft:oak_button', {
            button_pressed_bit: false,
            facing_direction: facingDirectionOf('up')
        });

        harness.interact(origin);

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: BUTTON_PRESS_TICKS.wooden }]);
    });

    it('releases a polished blackstone button on the stone schedule', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:polished_blackstone_button');
        harness.dimension.set(origin, 'minecraft:polished_blackstone_button', {
            button_pressed_bit: false,
            facing_direction: facingDirectionOf('up')
        });

        harness.interact(origin);

        expect(harness.dimension.scheduled).toEqual([{ position: origin, delay: BUTTON_PRESS_TICKS.stone }]);
    });
});

describe('pressurePlateFamily', () => {
    it('puts out full power while something stands on it and releases when nothing does', () => {
        const harness = bindFamily(pressurePlateFamily, 'minecraft:wooden_pressure_plate');
        harness.dimension.set(origin, 'minecraft:wooden_pressure_plate', { redstone_signal: 0 });
        harness.dimension.addEntity('minecraft:player', origin);

        harness.stepOn(origin);

        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(15);

        harness.dimension.removeEntity(1);
        harness.tick(origin);

        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(0);
        expect(harness.dimension.blockSounds.map(({ name }) => name)).toEqual([
            'pressure-plate-click-on',
            'pressure-plate-click-off'
        ]);
    });

    it('counts entities on the weighted plates', () => {
        const harness = bindFamily(pressurePlateFamily, 'minecraft:heavy_weighted_pressure_plate');
        harness.dimension.set(origin, 'minecraft:heavy_weighted_pressure_plate', { redstone_signal: 0 });
        for (let count = 0; count < 25; count += 1) harness.dimension.addEntity('minecraft:item', origin);

        harness.stepOn(origin);

        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(3);

        // More weight changes the signal but not whether the plate is down, so it clicks once.
        for (let count = 0; count < 25; count += 1) harness.dimension.addEntity('minecraft:item', origin);
        harness.tick(origin);
        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(5);
        expect(harness.dimension.blockSounds.map(({ name }) => name)).toEqual(['pressure-plate-click-on']);
    });
});

describe('pressurePlateFamily: sensitivity', () => {
    const below = { x: 0, y: -1, z: 0 };
    const plateWith = (identifier: string, entity: string) => {
        const harness = bindFamily(pressurePlateFamily, identifier);
        harness.dimension.livingEntities = new Set(['minecraft:player', 'minecraft:pig']);
        harness.dimension.set(below, 'minecraft:stone');
        harness.dimension.set(origin, identifier, { redstone_signal: 0 });
        harness.dimension.addEntity(entity, origin);
        harness.stepOn(origin, { identifier: entity, position: origin });
        return harness;
    };

    it.each(['minecraft:stone_pressure_plate', 'minecraft:polished_blackstone_pressure_plate'])(
        'leaves %s up under a dropped item and pushes it down under a mob',
        (identifier) => {
            const item = plateWith(identifier, 'minecraft:item');
            expect(item.dimension.stateAt(origin, 'redstone_signal')).toBe(0);
            expect(item.dimension.scheduled).toEqual([]);
            expect(item.dimension.blockSounds).toEqual([]);

            const pig = plateWith(identifier, 'minecraft:pig');
            expect(pig.dimension.stateAt(origin, 'redstone_signal')).toBe(15);
        }
    );

    it('releases a stone plate a mob left even while an item still lies on it', () => {
        const harness = plateWith('minecraft:stone_pressure_plate', 'minecraft:pig');
        harness.dimension.addEntity('minecraft:item', origin);
        harness.dimension.removeEntity(1);

        harness.tick(origin);

        expect(harness.dimension.stateAt(origin, 'redstone_signal')).toBe(0);
    });

    it.each(['minecraft:wooden_pressure_plate', 'minecraft:light_weighted_pressure_plate'])(
        'pushes %s down under a dropped item',
        (identifier) => {
            expect(
                plateWith(identifier, 'minecraft:item').dimension.stateAt(origin, 'redstone_signal')
            ).toBeGreaterThan(0);
        }
    );
});

describe('pressurePlateFamily: support', () => {
    const below = { x: 0, y: -1, z: 0 };
    const plate = 'minecraft:stone_pressure_plate';

    it('refuses a placement on another pressure plate and allows one on stone', () => {
        const harness = bindFamily(pressurePlateFamily, plate);
        harness.dimension.defineProperties(plate, { pushReaction: 'popped' });
        harness.dimension.set(below, plate, { redstone_signal: 0 });
        harness.dimension.set(origin, plate, { redstone_signal: 0 });

        expect(harness.beforePlace(origin)).toBe(true);

        harness.dimension.set(below, 'minecraft:stone');
        expect(harness.beforePlace(origin)).toBe(false);
    });

    it('pops when the block below goes', () => {
        const harness = bindFamily(pressurePlateFamily, plate);
        harness.dimension.set(below, 'minecraft:stone');
        harness.dimension.set(origin, plate, { redstone_signal: 0 });
        harness.dimension.set(below, AIR);

        harness.neighborChanged(origin, 'down');

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });
});

describe('railFamily', () => {
    it('pops without a block below and follows the power on a powered rail', () => {
        const harness = bindFamily(railFamily, 'minecraft:golden_rail');
        harness.dimension.set(origin, 'minecraft:golden_rail', { rail_data_bit: false, rail_direction: 0 });

        // `PoweredRailBlock.updateState` reads the signal reaching the rail from the world.
        harness.dimension.setPower(origin, 15);
        harness.redstone(origin, 15);

        // The palette spells the bit as 0 or 1.
        expect(Boolean(harness.dimension.stateAt(origin, 'rail_data_bit'))).toBe(true);

        harness.neighborChanged(origin, 'down');

        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
    });
    it('powers a detector rail while a minecart is on it, as DetectorRailBlock does', () => {
        const harness = bindFamily(railFamily, 'minecraft:detector_rail');
        harness.dimension.set(below(origin), 'minecraft:stone');
        harness.dimension.set(origin, 'minecraft:detector_rail', { rail_data_bit: false, rail_direction: 0 });
        const cart = harness.dimension.addEntity('minecraft:minecart', origin);

        harness.stepOn(origin, { identifier: 'minecraft:minecart', position: origin });

        expect(harness.dimension.stateAt(origin, 'rail_data_bit')).toBe(true);
        // The rail and the block it powers strongly below both hear of it, and it checks again in 20.
        expect(harness.dimension.notified).toContainEqual(origin);
        expect(harness.dimension.notified).toContainEqual({ ...origin, y: origin.y - 1 });
        expect(harness.dimension.scheduled).toContainEqual({ position: origin, delay: 20 });

        harness.tick(origin);
        expect(harness.dimension.stateAt(origin, 'rail_data_bit')).toBe(true);
        // Each check tells the comparators reading the rail, since the minecart's contents may
        // have changed while the rail stayed powered.
        expect(harness.dimension.outputSignalUpdates).toEqual([origin, origin]);

        harness.dimension.removeEntity(cart);
        harness.tick(origin);
        expect(harness.dimension.stateAt(origin, 'rail_data_bit')).toBe(false);
    });

    it('ignores a minecart on a detector rail with nothing to hold it, as checkPressed asks canSurvive', () => {
        const harness = bindFamily(railFamily, 'minecraft:detector_rail');
        harness.dimension.set(origin, 'minecraft:detector_rail', { rail_data_bit: false, rail_direction: 0 });
        harness.dimension.addEntity('minecraft:minecart', origin);

        harness.stepOn(origin, { identifier: 'minecraft:minecart', position: origin });

        expect(harness.dimension.stateAt(origin, 'rail_data_bit')).toBe(false);
    });

    it('joins the rails beside a rail placed among them', () => {
        const harness = bindFamily(railFamily, 'minecraft:rail');
        const east = { x: 1, y: 0, z: 0 };
        const south = { x: 0, y: 0, z: 1 };
        for (const at of [origin, east, south]) harness.dimension.set(below(at), 'minecraft:stone');
        harness.dimension.set(east, ...bedrockRail('minecraft:rail', 'north_south'));
        harness.dimension.set(south, ...bedrockRail('minecraft:rail', 'north_south'));
        harness.dimension.set(origin, ...bedrockRail('minecraft:rail', 'north_south'));

        harness.place(origin);

        expect(javaShapeAt(harness.dimension.block(origin))).toBe('south_east');
        expect(javaShapeAt(harness.dimension.block(east))).toBe('east_west');
        expect(javaShapeAt(harness.dimension.block(south))).toBe('north_south');
    });

    it('turns a plain rail where three rails meet when a redstone component beside it changes', () => {
        const harness = bindFamily(railFamily, 'minecraft:rail');
        harness.dimension.isSignalSource = (block) => block.identifier === 'minecraft:lever';
        const west = { x: -1, y: 0, z: 0 };
        const east = { x: 1, y: 0, z: 0 };
        const south = { x: 0, y: 0, z: 1 };
        const north = { x: 0, y: 0, z: -1 };
        for (const at of [origin, west, east, south]) harness.dimension.set(below(at), 'minecraft:stone');
        for (const at of [origin, west, east]) harness.dimension.set(at, ...bedrockRail('minecraft:rail', 'east_west'));
        harness.dimension.set(south, ...bedrockRail('minecraft:rail', 'north_south'));
        harness.dimension.set(north, 'minecraft:lever');
        harness.dimension.setPower(origin, 15);

        // Stone changing beside it is no redstone component, so the junction stays.
        harness.neighborChanged(origin, 'north', harness.dimension.block(below(origin)));
        expect(javaShapeAt(harness.dimension.block(origin))).toBe('east_west');

        harness.neighborChanged(origin, 'north', harness.dimension.block(north));
        expect(javaShapeAt(harness.dimension.block(origin))).toBe('south_west');
    });

    it('leaves a detector rail off for anything but a minecart, and for the power reaching it', () => {
        const harness = bindFamily(railFamily, 'minecraft:detector_rail');
        harness.dimension.set(origin, 'minecraft:detector_rail', { rail_data_bit: false, rail_direction: 0 });
        harness.dimension.addEntity('minecraft:player', origin);

        harness.stepOn(origin);
        harness.redstone(origin, 15);

        expect(harness.dimension.stateAt(origin, 'rail_data_bit')).toBe(false);
    });
});

describe('redstone lamp placement', () => {
    it("lights a lamp placed beside power, as Java's RedstoneLampBlock.getStateForPlacement does", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:redstone_lamp');
        harness.dimension.set(origin, 'minecraft:redstone_lamp');
        harness.dimension.setPower(origin, 15);

        harness.place(origin);

        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:lit_redstone_lamp');
    });
});

describe('what a comparator reads from a block behind it', () => {
    const behind = { x: 0, y: 0, z: -1 };
    const comparator = { x: 0, y: 0, z: 0 };
    const reading = (identifier: string, states: Record<string, string | number | boolean>) => {
        const harness = bindFamily(redstoneFamily, 'minecraft:unpowered_comparator');
        // A comparator facing north reads the block to its north, its input side.
        harness.dimension.set(comparator, 'minecraft:unpowered_comparator', {
            'minecraft:cardinal_direction': 'north'
        });
        harness.dimension.set(behind, identifier, states);
        return comparatorInput(harness.dimension, harness.dimension.block(comparator));
    };

    it("reads a whole cake as 14 and a cauldron by Java's level, as their getAnalogOutputSignal do", () => {
        expect(reading('minecraft:cake', { bite_counter: 0 })).toBe(14);
        expect(reading('minecraft:cauldron', { fill_level: 6, cauldron_liquid: 'water' })).toBe(3);
        expect(reading('minecraft:respawn_anchor', { respawn_anchor_charge: 1 })).toBe(3);
    });
});

describe('redstoneFamily: a projectile', () => {
    it("primes TNT for a burning projectile that may change the world, as Java's TntBlock does", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:tnt');
        harness.dimension.set(origin, 'minecraft:tnt', { explode_bit: false });

        harness.projectileHit(origin);
        harness.projectileHit(origin, { onFire: true, mayInteract: false });
        expect(harness.dimension.identifierAt(origin)).toBe('minecraft:tnt');

        harness.projectileHit(origin, { onFire: true });
        expect(harness.dimension.identifierAt(origin)).toBe(AIR);
        expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual(['minecraft:tnt']);
    });

    it('rings a bell', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:bell');
        harness.dimension.set(origin, 'minecraft:bell');
        harness.projectileHit(origin);
        expect(harness.dimension.bells).toEqual([origin]);
    });
});

describe('redstoneFamily: a jukebox', () => {
    it("takes one of a held disc and plays its song, then pops it out and stops, as Java's jukebox does", () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:jukebox');
        harness.dimension.set(origin, 'minecraft:jukebox');
        harness.dimension.setBlockData(origin, { items: [undefined], capacity: 1 });

        expect(harness.interact(origin, { itemStack: heldItem('minecraft:music_disc_cat') })).toEqual({
            consumed: true,
            consumesHeldItem: true
        });
        expect(harness.dimension.getBlockData(origin)?.items?.[0]).toEqual({
            identifier: 'minecraft:music_disc_cat',
            count: 1
        });

        harness.interact(origin);

        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:music_disc_cat']);
        expect(harness.dimension.records.map((entry) => entry.record)).toEqual(['record.cat', undefined]);
    });

    it('takes nothing but a disc', () => {
        const harness = bindFamily(redstoneFamily, 'minecraft:jukebox');
        harness.dimension.set(origin, 'minecraft:jukebox');
        expect(harness.interact(origin, { itemStack: heldItem('minecraft:stick') })).toBeUndefined();
    });
});

describe('buttonFamily: arrows', () => {
    const at = { x: 0, y: 1, z: 0 };
    const arrow = { identifier: 'minecraft:arrow', position: at };

    it('holds a wooden button down while an arrow stays in it', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:oak_button');
        harness.dimension.set(at, 'minecraft:oak_button', { button_pressed_bit: false, facing_direction: 1 });
        harness.dimension.addEntity('minecraft:arrow', at);

        harness.stepOn(at, arrow);
        expect(harness.dimension.stateAt(at, 'button_pressed_bit')).toBe(true);
        harness.tick(at);
        expect(harness.dimension.stateAt(at, 'button_pressed_bit')).toBe(true);

        for (const entity of harness.dimension.entities) harness.dimension.removeEntity(entity.id);
        harness.tick(at);
        expect(harness.dimension.stateAt(at, 'button_pressed_bit')).toBe(false);
    });

    it('ignores an arrow in a stone button', () => {
        const harness = bindFamily(buttonFamily, 'minecraft:stone_button');
        harness.dimension.set(at, 'minecraft:stone_button', { button_pressed_bit: false, facing_direction: 1 });

        harness.stepOn(at, arrow);

        expect(harness.dimension.stateAt(at, 'button_pressed_bit')).toBe(false);
    });
});

describe('redstoneFamily sculk sensors', () => {
    it.each([
        ['minecraft:sculk_sensor', 30],
        ['minecraft:calibrated_sculk_sensor', 10]
    ])('keeps %s active for %i ticks, then cools it down for 10, as Java does', (identifier, activeTicks) => {
        const harness = bindFamily(redstoneFamily, identifier);
        harness.dimension.set(origin, identifier, { sculk_sensor_phase: 0 });

        harness.standOn(origin);
        expect(harness.dimension.scheduled.at(-1)).toEqual({ position: origin, delay: activeTicks });
        harness.tick(origin);
        expect(harness.dimension.scheduled.at(-1)).toEqual({ position: origin, delay: 10 });
    });

    it.each(['minecraft:sculk_sensor', 'minecraft:calibrated_sculk_sensor'])(
        'sets off %s for what stands on it and walks it back to rest',
        (identifier) => {
            const harness = bindFamily(redstoneFamily, identifier);
            harness.dimension.set(origin, identifier, { sculk_sensor_phase: 0 });

            harness.standOn(origin);
            expect(harness.dimension.stateAt(origin, 'sculk_sensor_phase')).toBe(1);
            harness.tick(origin);
            expect(harness.dimension.stateAt(origin, 'sculk_sensor_phase')).toBe(2);
            harness.tick(origin);
            expect(harness.dimension.stateAt(origin, 'sculk_sensor_phase')).toBe(0);
        }
    );
});
