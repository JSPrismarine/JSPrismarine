import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { Gametype } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { BlockEntityData } from '../../content/world/adapter';
import type { ServerContent } from '../../content/ServerContent';
import { DISABLED_SLOTS_FIELD } from '../../inventory/crafterSlots';
import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { STEVE } from '../../testing/sessionIdentity.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type Chunk from '../../world/chunk/Chunk';
import type { World } from '../../world/World';
import ToggleCrafterSlotHandler from './ToggleCrafterSlotHandler';

/** A stone axe, as a crafter's record holds a stack. */
const AXE = { identifier: 'minecraft:stone_axe', count: 1 };

/**
 * A player two blocks from `block`, whose record starts as `data`, with another player at the same
 * world. Each records the properties it was shown.
 */
const scene = (block: string | null = 'minecraft:crafter', data?: BlockEntityData, gamemode = Gametype.SURVIVAL) => {
    let record = data;
    const writes: BlockEntityData[] = [];
    const shown: string[] = [];
    const viewer = (name: string) =>
        stub<PlayerSession>({
            sendContainerData: async (at, properties) =>
                void shown.push(`${name} ${at.getX()},${at.getY()},${at.getZ()} ${JSON.stringify([...properties])}`)
        });
    const other = viewer('alex');
    const world = stub<World>({
        // A null block is a chunk that is not loaded.
        getLoadedChunk: () =>
            block === null
                ? null
                : stub<NonNullable<ReturnType<World['getLoadedChunk']>>>({
                      getBlock: () => stub<ReturnType<Chunk['getBlock']>>({ name: block })
                  }),
        getDimension: () => stub<ReturnType<World['getDimension']>>({ name: 'minecraft:overworld' }),
        getLevel: () => stub<ReturnType<World['getLevel']>>({ name: 'world' }),
        getViewers: () => [session, other]
    });
    const blocks = stub<ReturnType<ServerContent['world']['blockWorld']['at']>>({
        getBlockData: () => record,
        setBlockData: (_at, written) => {
            record = written;
            writes.push(written);
        }
    });
    const session: PlayerSession = stub<PlayerSession>({
        identity: STEVE,
        getPlayer: () => stubPlayerPort({ gamemode }),
        getViewPosition: () => new Vector3(0, 1, 0),
        getWorld: () => world,
        sendContainerData: async (at, properties) =>
            void shown.push(`steve ${at.getX()},${at.getY()},${at.getZ()} ${JSON.stringify([...properties])}`)
    });
    const toggle = async (slot: number, disabled: boolean) => {
        const { context, settled } = inputContext(session, {
            services: {
                content: stub<ServerContent>({
                    world: stub<ServerContent['world']>({
                        blockWorld: stub<ServerContent['world']['blockWorld']>({ at: () => blocks })
                    })
                })
            },
            log: stub<Logger>({ verbose: () => {} })
        });
        new ToggleCrafterSlotHandler().handle(
            { kind: 'toggleCrafterSlot', position: { x: 2, y: 1, z: 0 }, slot, disabled },
            context
        );
        await settled();
    };
    return { toggle, writes, shown, record: () => record };
};

describe('ToggleCrafterSlotHandler', () => {
    it("keeps the slot off on the crafter's record and shows it to every player at the crafter", async () => {
        const { toggle, record, shown } = scene('minecraft:crafter', { capacity: 9, items: [AXE] });

        await toggle(4, true);

        expect(record()).toEqual({ capacity: 9, items: [AXE], [DISABLED_SLOTS_FIELD]: [4] });
        expect(shown).toEqual(['steve 2,1,0 [[4,1]]', 'alex 2,1,0 [[4,1]]']);
    });

    it('turns a slot back on', async () => {
        const { toggle, record, shown } = scene('minecraft:crafter', { [DISABLED_SLOTS_FIELD]: [1, 4] });

        await toggle(4, false);

        expect(record()).toEqual({ [DISABLED_SLOTS_FIELD]: [1] });
        expect(shown).toEqual(['steve 2,1,0 [[4,0]]', 'alex 2,1,0 [[4,0]]']);
    });

    it('keeps a slot that holds a stack on, as vanilla does', async () => {
        const { toggle, writes, shown } = scene('minecraft:crafter', { items: [AXE] });

        await toggle(0, true);

        expect(writes).toEqual([]);
        expect(shown).toEqual([]);
    });

    it('writes nothing when the slot is already in that state', async () => {
        const { toggle, writes } = scene('minecraft:crafter', { [DISABLED_SLOTS_FIELD]: [4] });

        await toggle(4, true);

        expect(writes).toEqual([]);
    });

    it('drops a slot past the nine, a block that is no crafter, an unloaded chunk and a spectator', async () => {
        for (const [block, slot, gamemode] of [
            ['minecraft:crafter', 9, Gametype.SURVIVAL],
            ['minecraft:crafter', -1, Gametype.SURVIVAL],
            ['minecraft:dropper', 4, Gametype.SURVIVAL],
            [null, 4, Gametype.SURVIVAL],
            ['minecraft:crafter', 4, Gametype.SPECTATOR]
        ] as const) {
            const { toggle, writes } = scene(block, undefined, gamemode);
            await toggle(slot, true);
            expect(writes).toEqual([]);
        }
    });
});
