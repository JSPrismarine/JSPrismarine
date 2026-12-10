import type { BlockStateValue } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';
import { describe, expect, it } from 'vitest';

import { familyHooks } from '../family';
import type { PlaceOptions } from '../harness';
import { bindFamily, heldItem, silkTouchTool } from '../harness';
import { AIR } from '../identifiers';
import {
    chemistryFamily,
    glassFamily,
    hugeMushroomFamily,
    inertFamily,
    logFamily,
    oreFamily,
    plainBlockFamily
} from './simple';

const position = { x: 0, y: 0, z: 0 };

const requiresTool = {
    'jsprismarine:block_properties': {
        friction: 0.6,
        random_tick: false,
        requires_correct_tool: true,
        push_reaction: 'push_pull',
        source: 'java'
    }
};

describe('plainBlockFamily', () => {
    it("turns a huge mushroom block's face inward against the same block, as Java's updateShape does", () => {
        const harness = bindFamily(hugeMushroomFamily, 'minecraft:red_mushroom_block');
        const east = { x: 1, y: 0, z: 0 };
        const javaFaces = () => {
            const java = bedrockBlockStateToJava(
                'minecraft:red_mushroom_block',
                harness.dimension.block(position).states
            );
            return java.kind === 'mapped' ? java.java.properties : undefined;
        };
        // 3 is a cap's corner with its outside up, north and east, a pattern Bedrock can spell
        // with east turned in as well.
        harness.dimension.set(position, 'minecraft:red_mushroom_block', { huge_mushroom_bits: 3 });
        harness.dimension.set(east, 'minecraft:stone');
        harness.neighborChanged(position, 'east');
        expect(javaFaces()).toMatchObject({ up: 'true', north: 'true', east: 'true' });

        harness.dimension.set(east, 'minecraft:red_mushroom_block', { huge_mushroom_bits: 14 });
        harness.neighborChanged(position, 'east');

        expect(javaFaces()).toMatchObject({ up: 'true', north: 'true', east: 'false' });
    });

    it('drops itself when it is broken', () => {
        const harness = bindFamily(plainBlockFamily, 'minecraft:white_wool');
        harness.dimension.set(position, 'minecraft:white_wool');

        harness.breakBlock(position);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:white_wool', count: 1 }
        ]);
    });

    it('proposes the block drop for host tool validation', () => {
        const harness = bindFamily(plainBlockFamily, 'minecraft:obsidian', { components: requiresTool });
        harness.dimension.set(position, 'minecraft:obsidian');

        harness.breakBlock(position);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:obsidian', count: 1 }
        ]);
    });
});

describe('inertFamily and chemistryFamily', () => {
    it('implement no hooks at all', () => {
        expect(familyHooks(inertFamily)).toEqual([]);
        expect(familyHooks(chemistryFamily)).toEqual([]);
    });
});

describe('glassFamily', () => {
    it('shatters into nothing for a bare hand or a plain tool', () => {
        const harness = bindFamily(glassFamily, 'minecraft:glass');
        harness.dimension.set(position, 'minecraft:glass');

        harness.breakBlock(position);
        harness.dimension.set(position, 'minecraft:glass');
        harness.breakBlock(position, { itemStack: heldItem('minecraft:diamond_pickaxe') });

        expect(harness.dimension.drops).toEqual([]);
    });

    it('drops itself to a silk touch tool', () => {
        const harness = bindFamily(glassFamily, 'minecraft:glass');
        harness.dimension.set(position, 'minecraft:glass');

        harness.breakBlock(position, { itemStack: silkTouchTool() });

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:glass', count: 1 }
        ]);
    });

    // Java's packed and blue ice are plain blocks, so neither leaves water where it broke.
    it.each(['minecraft:packed_ice', 'minecraft:blue_ice'])(
        'leaves %s as air, and to silk touch as the block itself',
        (identifier) => {
            const harness = bindFamily(glassFamily, identifier);
            harness.dimension.set(position, identifier);
            harness.breakBlock(position, { itemStack: heldItem('minecraft:diamond_pickaxe') });

            expect(harness.dimension.identifierAt(position)).toBe(AIR);
            expect(harness.dimension.drops).toEqual([]);

            harness.dimension.set(position, identifier);
            harness.breakBlock(position, { itemStack: silkTouchTool() });

            expect(harness.dimension.identifierAt(position)).toBe(AIR);
            expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([{ identifier, count: 1 }]);
        }
    );

    it('does not melt packed ice in the light', () => {
        const harness = bindFamily(glassFamily, 'minecraft:packed_ice');
        harness.dimension.set(position, 'minecraft:packed_ice');

        harness.randomTick(position);

        expect(harness.dimension.identifierAt(position)).toBe('minecraft:packed_ice');
    });
});

describe('logFamily', () => {
    /** Places an oak log with one set of place options and reads back its axis. */
    const placeLog = (options: PlaceOptions): BlockStateValue | undefined => {
        const harness = bindFamily(logFamily, 'minecraft:oak_log');
        harness.dimension.set(position, 'minecraft:oak_log', { pillar_axis: 'y' });
        harness.place(position, options);
        return harness.dimension.stateAt(position, 'pillar_axis');
    };

    it('takes its axis from the clicked face, vertical placements included', () => {
        expect(placeLog({ face: 'up' })).toBe('y');
        expect(placeLog({ face: 'down' })).toBe('y');
        expect(placeLog({ face: 'east' })).toBe('x');
        expect(placeLog({ face: 'west' })).toBe('x');
        expect(placeLog({ face: 'north' })).toBe('z');
        expect(placeLog({ face: 'south' })).toBe('z');
    });

    it('falls back to the placer when the placement has no face', () => {
        expect(placeLog({ placedBy: { identifier: 'minecraft:player', position: { x: -5, y: 0, z: 0 } } })).toBe('x');
        expect(placeLog({ placedBy: undefined })).toBe('y');
    });

    it('lets the face win over the placer, which is what a vertical placement needs', () => {
        const axis = placeLog({
            face: 'up',
            placedBy: { identifier: 'minecraft:player', position: { x: -5, y: 0, z: 0 } }
        });

        expect(axis).toBe('y');
    });
});

describe('a pillar block outside the log family', () => {
    it("takes its axis from the clicked face as Java's RotatedPillarBlock does", () => {
        const harness = bindFamily(plainBlockFamily, 'minecraft:basalt');
        harness.dimension.set(position, 'minecraft:basalt', { pillar_axis: 'y' });

        harness.place(position, { face: 'east' });

        expect(harness.dimension.stateAt(position, 'pillar_axis')).toBe('x');
    });
});

describe('oreFamily', () => {
    it('drops the ore item and its experience', () => {
        const harness = bindFamily(oreFamily, 'minecraft:diamond_ore');
        harness.dimension.set(position, 'minecraft:diamond_ore');

        harness.breakBlock(position);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:diamond', count: 1 }
        ]);
        expect(harness.dimension.entities.map((entity) => entity.identifier)).toEqual(['minecraft:xp_orb']);
        // From the block's middle, Java's `Vec3.atCenterOf`.
        expect(harness.dimension.entities[0]?.position).toEqual({ x: 0.5, y: 0.5, z: 0.5 });
    });

    it('drops three raw copper and no experience', () => {
        const harness = bindFamily(oreFamily, 'minecraft:deepslate_copper_ore');
        harness.dimension.set(position, 'minecraft:deepslate_copper_ore');

        harness.breakBlock(position);

        expect(harness.dimension.drops.map((entry) => entry.drop)).toEqual([
            { identifier: 'minecraft:raw_copper', count: 3 }
        ]);
        expect(harness.dimension.entities).toEqual([]);
    });

    it('falls back to dropping itself for an ore it does not know', () => {
        const harness = bindFamily(oreFamily, 'minecraft:ancient_debris');
        harness.dimension.set(position, 'minecraft:ancient_debris');

        harness.breakBlock(position);

        expect(harness.dimension.drops.map((entry) => entry.drop.identifier)).toEqual(['minecraft:ancient_debris']);
    });

    it('lights a redstone ore stood on, as RedStoneOreBlock.stepOn does, but not for a sneaking player', () => {
        for (const [ore, lit] of [
            ['minecraft:redstone_ore', 'minecraft:lit_redstone_ore'],
            ['minecraft:deepslate_redstone_ore', 'minecraft:lit_deepslate_redstone_ore']
        ] as const) {
            const harness = bindFamily(oreFamily, ore);
            harness.dimension.set(position, ore);

            harness.stepOn(position);
            expect(harness.dimension.identifierAt(position), 'walking into it').toBe(ore);
            harness.standOn(position, { identifier: 'minecraft:player', position, sneaking: true });
            expect(harness.dimension.identifierAt(position), 'a sneaking player').toBe(ore);

            harness.standOn(position, { identifier: 'minecraft:zombie', position });
            expect(harness.dimension.identifierAt(position)).toBe(lit);
        }
    });
});
