import { describe, expect, it } from 'vitest';

import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { stub } from '../testing/stub.test.helper';
import type { Level } from './Level';
import { transferToLevel } from './levelTransfer';
import type { DimensionTravel, MoveTarget } from './portal/DimensionTravel';
import type { World } from './World';

describe('a move to a place in the level the player is in', () => {
    it('is dropped when another move takes them to another level while the dimension is built', async () => {
        const arena = stub<World>({ getLevel: () => stub<Level>({ name: 'arena' }) });
        let built: (world: World) => void = () => {};
        const nether = new Promise<World>((resolve) => {
            built = resolve;
        });
        const lobby: Level = stub<Level>({
            name: 'lobby',
            loadedWorld: () => overworld,
            readyWorld: () => undefined,
            world: () => nether
        });
        const overworld: World = stub<World>({ getLevel: () => lobby });
        let current = overworld;
        const session = stub<PlayerSession>({
            getWorld: () => current,
            getPlayer: () => stub<ReturnType<PlayerSession['getPlayer']>>({ yaw: 0, pitch: 0 })
        });
        const filed: MoveTarget[] = [];
        const server = stub<Server>({
            getDimensionTravel: () =>
                stub<DimensionTravel>({
                    moveTo: async (_session, target) => {
                        filed.push(target);
                        return true;
                    }
                })
        });

        const move = transferToLevel(server, session, lobby, {
            place: { stem: 'minecraft:the_nether', feet: { x: 1, y: 2, z: 3 } }
        });
        built(stub<World>({ getLevel: () => lobby }));
        await move;
        expect(filed[0]?.ready()?.position.getX()).toBe(1);

        current = arena;
        expect(filed[0]?.ready()).toBeUndefined();
    });
});
