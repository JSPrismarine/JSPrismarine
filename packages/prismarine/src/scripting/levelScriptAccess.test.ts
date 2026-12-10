import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../block/state/BlockRuntimeIds';
import type { CommandManager } from '../command/CommandManager';
import type Server from '../Server';
import { stub } from '../testing/stub.test.helper';
import { Dimensions } from '../world/DimensionType';
import type { Level } from '../world/Level';
import type { World } from '../world/World';
import type WorldManager from '../world/WorldManager';
import { Item } from '../item/Item';
import { levelScriptAccess, scriptItemOf } from './levelScriptAccess';

describe('levelScriptAccess', () => {
    it("writes a script's setWaterlogged into the liquid layer: a still water source, or air", () => {
        const writes: [number, number, number, number][] = [];
        const world = stub<World>({
            getDimension: () => Dimensions.Overworld,
            setLoadedLiquidRuntimeId: (x, y, z, runtimeId) => {
                writes.push([x, y, z, runtimeId]);
                return true;
            }
        });
        const access = levelScriptAccess(
            stub<Server>(),
            stub<Level>({ worlds: () => [world].values(), getScoreboard: () => stub() })
        );

        access.setWaterlogged?.('minecraft:overworld', { x: 1, y: -60, z: 2 }, true);
        access.setWaterlogged?.('minecraft:overworld', { x: 1, y: -60, z: 2 }, false);
        access.setWaterlogged?.('minecraft:nether', { x: 1, y: -60, z: 2 }, true);

        expect(writes).toEqual([
            [1, -60, 2, BlockRuntimeIds.tryGetByState('minecraft:water', { liquid_depth: 0 })],
            [1, -60, 2, BlockRuntimeIds.getByName('minecraft:air')]
        ]);
    });

    it("runs a script's dimension command in its own level, so a positional selector reaches that level's players", () => {
        // Each command the command manager was asked to run, with where it runs.
        const ran: Parameters<CommandManager['runScriptCommand']>[] = [];
        const entry = stub<Level>({ name: 'world' });
        const level: Level = stub<Level>({
            name: 'skyblock',
            worlds: () => [world].values(),
            getScoreboard: () => stub()
        });
        const server: Server = stub<Server>({
            getCommandManager: () =>
                stub<CommandManager>({
                    runScriptCommand: (...call) => {
                        ran.push(call);
                        return { successCount: 0 };
                    }
                }),
            getWorldManager: () => stub<WorldManager>({ getEntryLevel: () => entry })
        });
        const world: World = stub<World>({
            getDimension: () => Dimensions.Overworld,
            getLevel: () => level,
            getServer: () => server
        });
        const access = levelScriptAccess(server, level);

        access.runCommand('effect @a[r=10] speed', { dimension: 'minecraft:overworld' });
        access.runCommand('effect @a[r=10] speed', { dimension: 'minecraft:nether' });

        // The level's name rides along with the dimension, as a player's command there carries it.
        // A call with no pack names no engine version.
        expect(ran).toEqual([
            ['effect @a[r=10] speed', { dimension: 'minecraft:overworld@skyblock' }, undefined],
            ['effect @a[r=10] speed', { dimension: 'minecraft:the_nether@skyblock' }, undefined]
        ]);
    });

    it("reads a stack's block permissions for a script", () => {
        const item = new Item({
            name: 'minecraft:diamond_pickaxe',
            count: 1,
            canDestroyBlocks: ['minecraft:stone'],
            canPlaceOnBlocks: ['minecraft:dirt']
        });

        expect(scriptItemOf(item)).toMatchObject({ canDestroy: ['minecraft:stone'], canPlaceOn: ['minecraft:dirt'] });
        expect(scriptItemOf(new Item({ name: 'minecraft:stone', count: 1 }))).toEqual({
            typeId: 'minecraft:stone',
            amount: 1
        });
    });
});
