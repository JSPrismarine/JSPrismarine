import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BEDROCK_ONLY_BLOCKS } from '@jsprismarine/mapping';
import { load } from '@jsprismarine/packs';
import { describe, expect, it } from 'vitest';

import { blockProperties, friction } from './components';
import { BLOCK_BEHAVIOR_NAMES, behaviorFor } from './families';
import { flattenBlockStates } from './flatten';
import { bedrockGeometrySourceOf, bedrockStaticCollisionBoxesOf, collisionShapeOf } from './geometry';
import { JAVA_BLOCK_PROPERTIES } from './javaProperties';
import { BEDROCK_FRICTION_CAP, generateVanillaOverlay } from './overlay';
import { vanillaBlockPalette } from './state';
import { resolveBlocks } from './types';

const packDirectory = join(import.meta.dirname, '..', 'vanilla_overlay');

const identifiers = () => vanillaBlockPalette().entries.map((entry) => entry.identifier);

const generated = () => generateVanillaOverlay(JAVA_BLOCK_PROPERTIES, identifiers());

describe('the jsprismarine_vanilla overlay generator', () => {
    it('declares one block definition for every block in the palette', () => {
        const pack = generated();
        const blocks = pack.files.filter((file) => file.path.startsWith('blocks/'));

        expect(blocks.map((file) => file.path).sort()).toEqual(
            identifiers()
                .map((identifier) => `blocks/${identifier.replace(/^[^:]*:/, '')}.block.json`)
                .sort()
        );
    });

    it('lists every mapping package Bedrock-only block as a reviewed exception', () => {
        const pack = generated();
        const exceptionIds = pack.exceptions.map((entry) => entry.identifier);

        expect(new Set(exceptionIds).size).toBe(exceptionIds.length);
        expect(new Set(exceptionIds)).toEqual(BEDROCK_ONLY_BLOCKS);
    });

    it('gives every exception a reason rather than a silent default', () => {
        for (const exception of generated().exceptions) {
            expect(exception.reason).not.toMatch(/no group explains why/);
            expect(exception.behavior).toBeTruthy();
        }
    });

    it('marks a Bedrock-only block as a fallback and a mapped block as Java-sourced', () => {
        const pack = generated();
        const read = (name: string) =>
            JSON.parse(pack.files.find((file) => file.path === `blocks/${name}.block.json`)!.content);

        expect(read('element_1')['minecraft:block'].components['jsprismarine:block_properties'].source).toBe(
            'fallback'
        );
        expect(read('stone')['minecraft:block'].components['jsprismarine:block_properties'].source).toBe('java');
    });

    it('clamps the icy frictions Mojang component cannot hold and keeps the Java value beside it', () => {
        const pack = generated();

        expect(pack.frictionClamps.map((clamp) => clamp.identifier)).toEqual([
            'minecraft:blue_ice',
            'minecraft:brittle_ice',
            'minecraft:frosted_ice',
            'minecraft:ice',
            'minecraft:packed_ice'
        ]);

        const blueIce = JSON.parse(pack.files.find((file) => file.path === 'blocks/blue_ice.block.json')!.content)[
            'minecraft:block'
        ].components;
        expect(blueIce['minecraft:friction']).toBe(BEDROCK_FRICTION_CAP);
        expect(blueIce['jsprismarine:block_properties'].friction).toBe(0.989);
    });

    it('names a behavior the family table knows for every block', () => {
        const known = new Set(BLOCK_BEHAVIOR_NAMES);

        for (const identifier of identifiers()) expect(known.has(behaviorFor(identifier))).toBe(true);
        expect(behaviorFor('minecraft:lit_redstone_lamp')).toBe('jsprismarine:redstone');
    });

    it('matches the committed pack, so the generator and the files cannot drift', () => {
        for (const file of generated().files) {
            const committed = readFileSync(join(packDirectory, ...file.path.split('/')), 'utf8').replace(/\r\n/g, '\n');
            expect(committed, file.path).toBe(file.content);
        }
    });
});

describe('the committed overlay pack', () => {
    it('keeps bedrock immovable in both movement components', () => {
        const definition = JSON.parse(readFileSync(join(packDirectory, 'blocks/bedrock.block.json'), 'utf8'));
        const components = definition['minecraft:block'].components;
        expect(components['minecraft:movable'].movement_type).toBe('immovable');
        expect(components['jsprismarine:block_properties'].push_reaction).toBe('immovable');
    });

    it('loads as a real Bedrock behavior pack', () => {
        const { definitions, diagnostics } = load([{ kind: 'directory', path: packDirectory }]);

        expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
        expect([...definitions.blocks.keys()].sort()).toEqual(identifiers().sort());
    });

    it('resolves into a type per block and a state per palette state', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());

        expect(resolved.diagnostics).toEqual([]);
        expect([...resolved.types.keys()].sort()).toEqual([...definitions.blocks.keys()].sort());
        expect(resolved.states).toHaveLength(vanillaBlockPalette().stateCount);
    });

    it('flattens into the per-state arrays the hot paths index', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const table = flattenBlockStates(resolved);

        const stone = resolved.types.get('minecraft:stone')!.state().runtimeId;
        expect(table.hardness[stone]).toBe(1.5);
        expect(table.blastResistance[stone]).toBe(6);
        expect(table.lightFilter[stone]).toBe(15);

        const blueIce = resolved.types.get('minecraft:blue_ice')!.state().runtimeId;
        expect(table.friction[blueIce]).toBeCloseTo(0.989, 5);

        const air = resolved.types.get('minecraft:air')!.state().runtimeId;
        expect(table.solid[air]).toBe(0);
        expect(table.solid[stone]).toBe(1);

        const wheat = resolved.types.get('minecraft:wheat')!.state().runtimeId;
        expect(table.randomTick[wheat]).toBe(1);
        expect(table.randomTick[stone]).toBe(0);

        expect(table.friction).toHaveLength(resolved.states.length);
    });

    it('lights each state at its own Java level: a lit candle by its count, an unlit campfire not at all', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const table = flattenBlockStates(resolved);
        const light = (identifier: string, states: Record<string, string | number | boolean>) =>
            table.lightEmission[resolved.types.get(identifier)!.state(states).runtimeId];

        expect(light('minecraft:candle', { candles: 0, lit: false })).toBe(0);
        expect(light('minecraft:candle', { candles: 0, lit: true })).toBe(3);
        expect(light('minecraft:candle', { candles: 3, lit: true })).toBe(12);
        expect(light('minecraft:campfire', { extinguished: false })).toBe(15);
        expect(light('minecraft:campfire', { extinguished: true })).toBe(0);
    });

    it('dampens light by each state as Java does: a full snow layer stops it, a thin one does not', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const table = flattenBlockStates(resolved);
        const dampening = (identifier: string, states: Record<string, string | number | boolean>) =>
            table.lightFilter[resolved.types.get(identifier)!.state(states).runtimeId];

        // Bedrock counts snow layers from 0, so a height of 7 is Java's eight layers.
        expect(dampening('minecraft:snow_layer', { height: 7, covered_bit: false })).toBe(15);
        expect(dampening('minecraft:snow_layer', { height: 3, covered_bit: false })).toBe(0);
        expect(dampening('minecraft:sea_pickle', { cluster_count: 0, dead_bit: false })).toBe(1);
        expect(dampening('minecraft:sea_pickle', { cluster_count: 0, dead_bit: true })).toBe(0);
    });

    it('does not make water or lava solid in the flattened collision table', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const table = flattenBlockStates(resolved);

        for (const identifier of [
            'minecraft:water',
            'minecraft:flowing_water',
            'minecraft:lava',
            'minecraft:flowing_lava'
        ]) {
            const type = resolved.types.get(identifier);
            if (type === undefined) throw new Error(`the vanilla overlay has no ${identifier} block`);

            for (const state of type.states) expect(table.solid[state.runtimeId], identifier).toBe(0);
        }
    });

    it('reads a captured static collision shape back from the pack as captured, x axis included', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        let asymmetric = 0;

        for (const identifier of identifiers()) {
            const captured = bedrockStaticCollisionBoxesOf(identifier);
            const type = resolved.types.get(identifier);
            if (captured === undefined || type === undefined) continue;

            const shape = collisionShapeOf(type.state());
            expect(shape.length, identifier).toBe(captured.length);
            shape.forEach((box, index) => {
                box.forEach((edge, axis) =>
                    expect(edge, `${identifier} box ${index} edge ${axis}`).toBeCloseTo(captured[index]![axis]!, 9)
                );
                // A box that is not centered on x is the case an unmirrored read gets wrong.
                if (Math.abs(box[0] + box[3] - 1) > 1e-9) asymmetric += 1;
            });
        }

        expect(asymmetric).toBeGreaterThan(0);
    });

    it('collides a block newer than the capture as the captured block it borrows from, in every state', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const typeOf = (identifier: string) => {
            const type = resolved.types.get(identifier);
            if (type === undefined) throw new Error(`the vanilla overlay has no ${identifier} block`);
            return type;
        };
        /** Each state of a block against the same state of another, by the state names both carry. */
        const expectSameShapes = (identifier: string, source: string) => {
            const lender = typeOf(source);
            const lenderStates = new Set(lender.model.states.map((definition) => definition.name));
            for (const state of typeOf(identifier).states) {
                const shared = Object.fromEntries(
                    Object.entries(state.values).filter(([name]) => lenderStates.has(name))
                );
                expect(collisionShapeOf(state), `${identifier} ${JSON.stringify(state.values)}`).toEqual(
                    collisionShapeOf(lender.state(shared))
                );
            }
        };

        // The kinds the issue names, against the block each kind is known by.
        expectSameShapes('minecraft:calcite_slab', 'minecraft:normal_stone_slab');
        expectSameShapes('minecraft:snow_brick_double_slab', 'minecraft:normal_stone_double_slab');
        expectSameShapes('minecraft:packed_ice_brick_stairs', 'minecraft:stone_stairs');
        expectSameShapes('minecraft:polished_calcite_brick_wall', 'minecraft:cobblestone_wall');
        expectSameShapes('minecraft:ice_crystal', 'minecraft:amethyst_cluster');
        expectSameShapes('minecraft:icicle', 'minecraft:pointed_dripstone');

        let borrowing = 0;
        for (const identifier of identifiers()) {
            const source = bedrockGeometrySourceOf(identifier);
            if (source === undefined) continue;
            borrowing += 1;
            expectSameShapes(identifier, source);
        }
        expect(borrowing).toBeGreaterThan(0);

        // A bottom slab is half a cell, a wall 1.5 blocks tall.
        expect(collisionShapeOf(typeOf('minecraft:calcite_slab').state())).toEqual([[0, 0, 0, 1, 0.5, 1]]);
        expect(Math.max(...collisionShapeOf(typeOf('minecraft:calcite_wall').state()).map((box) => box[4]))).toBe(1.5);
    });

    it('keeps the Java friction readable through the component that carries it', () => {
        const { definitions } = load([{ kind: 'directory', path: packDirectory }]);
        const resolved = resolveBlocks(definitions.blocks.values());
        const state = resolved.types.get('minecraft:blue_ice')!.state().content;

        expect(state.params(friction)).toBe(BEDROCK_FRICTION_CAP);
        expect(state.params(blockProperties)?.friction).toBe(0.989);
    });
});
