import { Vector3 } from '@jsprismarine/math';
import { DisconnectReason, Gametype, WindowTypes } from '@jsprismarine/minecraft';
import type { MoveMode } from './presenter/SessionPresenter';
import { describe, expect, it, vi } from 'vitest';
import type PlayerSession from './PlayerSession';
import { AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { ShownEntity } from '../world/ShownActor';
import { PORTAL_COOLDOWN_TICKS } from '../entity/PortalContact';
import { blockMiningOf, playerMiningOf } from '../world/BlockMining';
import { EYE_HEIGHT } from '../entity/playerEyes';
import { MAX_AIR_TICKS, MetadataFlag } from '@jsprismarine/protocol/bedrock/wire/structures/Metadata';
import { ActorEvent } from '@jsprismarine/minecraft';
import ChangeDimensionPacket from '@jsprismarine/protocol/bedrock/packet/ChangeDimensionPacket';
import DeathInfoPacket from '@jsprismarine/protocol/bedrock/packet/DeathInfoPacket';
import RemoveActorPacket from '@jsprismarine/protocol/bedrock/packet/RemoveActorPacket';
import { PlayerRespawnState } from '@jsprismarine/minecraft';
import RespawnPacket from '@jsprismarine/protocol/bedrock/packet/RespawnPacket';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import { fakePlayer } from '../testing/fakePlayer.test.helper';
import { stub } from '../testing/stub.test.helper';
import type { Block } from '../block/Block';
import { Dimensions } from '../world/DimensionType';
import { PORTALS } from '../world/portal/rules';
import type { Level } from '../world/Level';
import type { WorldManager } from '../world/WorldManager';
import { Position } from '../world/Position';
import type { BlockMining } from '../world/BlockMining';
import type { DimensionTravel } from '../world/portal/DimensionTravel';
import type { RespawnAnswer } from '../world/RespawnSearch';
import type { World } from '../world/World';
import { WorldBorder } from '../world/WorldBorder';
import { respawnPointOf } from '../testing/respawnPoint.test.helper';
import { Item } from '../item/Item';

/**
 * Runs `n` ticks, the way the world does: the input step, the player's actor and its own part,
 * then the store's entity pass, which runs the player systems.
 */
/**
 * Ticks underwater from full air until the first drowning blow has landed and been answered:
 * Java's air runs on to -20, so the blow lands on the 320th tick, and one more lets its sends go.
 */
const UNTIL_DROWNED = MAX_AIR_TICKS + 21;

const tick = async (session: PlayerSession, n: number, from = 1) => {
    for (let i = 0; i < n; i++) {
        // The input step first, as a tick runs it, which is where a death's respawn answer lands.
        session.getServer().getRespawnRequests().admit();
        // The level clock the store's void and grace periods read.
        vi.spyOn(session.getWorld(), 'getTicks').mockReturnValue(from + i);
        await session.getActor()?.update(from + i);
        await session
            .getWorld()
            .dataEntities()
            .tick(from + i);
    }
};

/** {@link tick}, each inside a tick of the store's log, whose changes replication then sends. */
const replicatedTicks = async (fake: ReturnType<typeof fakePlayer>, n: number) => {
    for (let i = 0; i < n; i++) await fake.logTick(() => tick(fake.session, 1, 1 + i));
};

/** Walks the player `blocks` meters east, one meter at a time, as movement packets do. */
const move = async (session: PlayerSession, blocks: number, type: MoveMode = 'normal') => {
    for (let i = 0; i < blocks; i++) {
        const position = session.getViewPosition();
        await session.setPlayerPosition({ position: new Vector3(position.getX() + 1, 64, 0), type }, false);
    }
};

describe("PlayerSession's player", () => {
    describe('setPosition', () => {
        it('broadcasts the new rotation with the position', async () => {
            const { session, world } = fakePlayer();
            const rotations: Array<[number, number, number]> = [];
            vi.spyOn(world, 'broadcastMove').mockImplementation(async (entity) => {
                rotations.push([entity.pitch, entity.yaw, entity.headYaw]);
            });

            await session.setPlayerPosition(
                { position: new Vector3(1, 64, 0), pitch: 17, yaw: 123, headYaw: 120 },
                false
            );

            expect(rotations).toStrictEqual([[17, 123, 120]]);
        });

        it('tells observers to snap to a teleport or a respawn but not to a step', async () => {
            const { session, world } = fakePlayer();
            const snaps: boolean[] = [];
            vi.spyOn(world, 'broadcastMove').mockImplementation(async (_entity, teleport) => {
                snaps.push(teleport ?? false);
            });

            await session.setPlayerPosition({ position: new Vector3(1, 64, 0) }, false);
            await session.setPlayerPosition({ position: new Vector3(90, 64, 0), type: 'teleport' }, false);
            await session.setPlayerPosition({ position: new Vector3(0, 64, 0), type: 'respawn' }, false);

            expect(snaps).toStrictEqual([false, true, true]);
        });

        it('treats the entity teleport option as a teleport', async () => {
            const { session, world } = fakePlayer();
            const snaps: boolean[] = [];
            vi.spyOn(world, 'broadcastMove').mockImplementation(async (_entity, teleport) => {
                snaps.push(teleport ?? false);
            });
            const sendMove = vi.spyOn(session, 'sendMove').mockResolvedValue();

            await session.setPlayerPosition({ position: new Vector3(90, 64, 0), type: 'teleport' });

            expect(snaps).toStrictEqual([true]);
            expect(sendMove).toHaveBeenCalledWith(session.shown(), 'teleport');
        });
    });

    describe("the fixture's world", () => {
        it('takes the entity out of its store on a removal and back in on an addition', async () => {
            const { session, player, world, live } = fakePlayer();

            await world.removePlayer(session);
            expect(live.runtime.store.has(player.id)).toBe(false);

            await world.addPlayer(session);
            expect(live.runtime.store.get(player.id)).toBe(player.entity);
        });
    });

    describe('isOp', () => {
        it('checks operator status by subject', () => {
            const { session, isOp } = fakePlayer();

            session.isOp();

            expect(isOp).toHaveBeenCalledWith(session.identity.subject);
        });
    });

    describe('enable', () => {
        it('sends nothing', async () => {
            // It runs during login, before the client has `PlayStatus(LoginSuccess)`. The
            // gamemode, settings and abilities it used to send from here now go out from the
            // join burst after StartGame, where a retail client will accept them.
            const { session, sent } = fakePlayer();
            // The fixture's session has joined already; this one is still logging in.
            session['joined'] = false;
            expect(session.isConnected()).toBe(false);

            await session.join();

            expect(sent).toEqual([]);
            expect(session.isConnected()).toBe(true);
        });

        it('posts playerConnect with the address, and playerDisconnect once before the world lets go', async () => {
            const { session, server, roster } = fakePlayer({ name: 'Visitor' });
            const { events } = server.getKernel();
            const seen: string[] = [];
            events.on('playerConnect', (event) => void seen.push(`connect ${event.getInetAddr().getAddress()}`));
            // What the world had been asked to do with the player when the listener ran.
            events.on('playerDisconnect', () => void seen.push(`disconnect after [${roster.join(', ')}]`));

            session.enable();
            await session.join();
            await session.leave();

            // The save and the removal come after the event, so a listener still finds the player.
            expect(seen).toEqual(['connect 127.0.0.1', 'disconnect after []']);
            expect(roster).toEqual(['save', 'remove']);
        });

        it('puts the cursor, the crafting grid and an open window back in the inventory before it saves', async () => {
            // What the inventory held when the record was built, which is when the save is called.
            const saved: (string | null)[] = [];
            const { session, dropped } = fakePlayer({
                name: 'Leaver',
                onSave: () => saved.push(inventory.container('inventory').get(0)?.getName() ?? null)
            });
            await session.join();
            const player = session.getPlayer();
            const inventory = player.getInventory();
            // A full inventory but for one slot, so one of the three stacks has to fall.
            for (let slot = 1; slot < inventory.container('inventory').size; slot++) {
                inventory.container('inventory').set(slot, new Item({ name: 'minecraft:dirt', count: 64 }));
            }
            inventory.container('cursor').set(0, new Item({ name: 'minecraft:diamond', count: 3 }));
            player.getCraftingInput().set(0, new Item({ name: 'minecraft:oak_planks', count: 2 }));
            session['blockContainer'] = {
                windowId: 4,
                position: new Vector3(0, 0, 0),
                identifier: 'minecraft:anvil',
                screen: WindowTypes.ANVIL,
                inputs: [new Item({ name: 'minecraft:iron_sword', count: 1 }), null, null],
                bookshelfPower: 0
            };

            await session.leave();

            expect(saved).toEqual(['minecraft:diamond']);
            expect(inventory.container('cursor').get(0)).toBeNull();
            expect(player.getCraftingInput().isEmpty()).toBe(true);
            // The two that did not fit fall rather than vanish.
            expect(dropped.map((item) => item.getName()).sort()).toEqual([
                'minecraft:iron_sword',
                'minecraft:oak_planks'
            ]);
        });

        it('saves each loose stack exactly once, however many times they are handed back', async () => {
            // Every stack the main inventory held, by name and count, when the save was called.
            let saved: (string | number)[][] = [];
            const { session, dropped } = fakePlayer({
                name: 'Leaver',
                onSave: () => {
                    saved = inventory
                        .container('inventory')
                        .stacks()
                        .map((item) => [item.getName(), item.count]);
                }
            });
            await session.join();
            const player = session.getPlayer();
            const inventory = player.getInventory();
            const anvilInputs = [new Item({ name: 'minecraft:iron_sword', count: 1 }), null, null];
            inventory.container('cursor').set(0, new Item({ name: 'minecraft:diamond', count: 3 }));
            player.getCraftingInput().set(4, new Item({ name: 'minecraft:oak_planks', count: 2 }));
            session['blockContainer'] = {
                windowId: 4,
                position: new Vector3(0, 0, 0),
                identifier: 'minecraft:anvil',
                screen: WindowTypes.ANVIL,
                inputs: anvilInputs,
                bookshelfPower: 0
            };

            // Twice: once on its own and once as the leave runs it.
            session['returnLooseStacks']();
            await session.leave();

            expect(saved.toSorted()).toEqual([
                ['minecraft:diamond', 3],
                ['minecraft:iron_sword', 1],
                ['minecraft:oak_planks', 2]
            ]);
            expect(inventory.container('cursor').get(0)).toBeNull();
            expect(player.getCraftingInput().isEmpty()).toBe(true);
            expect(anvilInputs).toEqual([null, null, null]);
            expect(dropped).toEqual([]);
        });

        it('hands nothing back after a death dropped the loose stacks', async () => {
            const { session, player, dropped } = fakePlayer({ gameRules: { keepinventory: false } });
            const inventory = player.getInventory();
            const anvilInputs = [new Item({ name: 'minecraft:iron_sword', count: 1 }), null, null];
            inventory.container('cursor').set(0, new Item({ name: 'minecraft:apple' }));
            player.getCraftingInput().set(0, new Item({ name: 'minecraft:oak_planks' }));
            session['blockContainer'] = {
                windowId: 4,
                position: new Vector3(0, 0, 0),
                identifier: 'minecraft:anvil',
                screen: WindowTypes.ANVIL,
                inputs: anvilInputs,
                bookshelfPower: 0
            };
            const actor = session.getActor();
            if (actor === undefined) throw new TypeError('the player has no actor');
            await session['dropOnDeath'](actor);
            const droppedAtDeath = dropped.map((item) => item.getName()).toSorted();

            session['returnLooseStacks']();

            expect(droppedAtDeath).toEqual(['minecraft:apple', 'minecraft:iron_sword', 'minecraft:oak_planks']);
            expect(dropped.map((item) => item.getName()).toSorted()).toEqual(droppedAtDeath);
            expect(inventory.container('inventory').stacks()).toEqual([]);
            expect(inventory.container('cursor').get(0)).toBeNull();
            expect(player.getCraftingInput().isEmpty()).toBe(true);
        });

        it('joins the chat fan-out under its key, which disable leaves', async () => {
            const { session, server } = fakePlayer({ name: 'Chatter' });
            const chat = server.getChatManager();

            await session.join();
            expect(chat.hasJoined('Chatter')).toBe(true);

            await session.leave();
            expect(chat.hasJoined('Chatter')).toBe(false);
        });
    });

    describe('kick', () => {
        it('disconnects with the reason shown and the kicked code', async () => {
            const { session, disconnects } = fakePlayer();

            await session.kick('Cheating');

            expect(disconnects).toEqual([['Cheating', false, DisconnectReason.KICKED]]);
        });

        it('passes another code through, as the shutdown does', async () => {
            const { session, disconnects } = fakePlayer();

            await session.kick('Server closed.', DisconnectReason.SHUTDOWN);

            expect(disconnects).toEqual([['Server closed.', false, DisconnectReason.SHUTDOWN]]);
        });
    });

    describe('attributes at spawn', () => {
        it('spawns fed, not starving', () => {
            const { player } = fakePlayer();

            expect(player.getFood()).toBe(20);
            expect(player.getSaturation()).toBe(5);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(0);
        });

        it('spawns with a full breath, so no bubbles are shown', () => {
            const { player } = fakePlayer();

            expect(player.metadata.air).toBe(MAX_AIR_TICKS);
            expect(player.metadata.getPropertyValue(MetadataFlag.MAX_AIR)).toBe(MAX_AIR_TICKS);
        });
    });

    describe('hunger', () => {
        it('spends nothing while the counter is at four, as Java waits until it is above', async () => {
            const { session, player } = fakePlayer();

            session.inputs().exhaustPlayer(player, 4);
            await tick(session, 1);
            expect(player.getSaturation()).toBe(5);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(4);
        });

        it('spends four exhaustion per point of saturation and keeps the remainder', async () => {
            const { session, player } = fakePlayer();

            session.inputs().exhaustPlayer(player, 4.5);
            await tick(session, 1);
            expect(player.getSaturation()).toBe(4);
            expect(player.getFood()).toBe(20);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(0.5);
        });

        it('eats into food once saturation is gone', async () => {
            const { session, player } = fakePlayer();
            player.setSaturation(0);

            session.inputs().exhaustPlayer(player, 4.5);
            await tick(session, 1);
            expect(player.getFood()).toBe(19);
        });

        it('spends one step a tick for a large amount', async () => {
            const { session, player } = fakePlayer();

            session.inputs().exhaustPlayer(player, 12.5);
            await tick(session, 1);
            expect(player.getSaturation()).toBe(4);
            await tick(session, 2, 2);
            expect(player.getSaturation()).toBe(2);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(0.5);
        });

        it('caps the counter at 40', () => {
            const { session, player } = fakePlayer();

            session.inputs().exhaustPlayer(player, 4 * 100);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(40);
        });

        it('never drops below an empty bar', async () => {
            const { session, player } = fakePlayer();
            player.setFood(1);
            player.setSaturation(0);

            session.inputs().exhaustPlayer(player, 40);
            await tick(session, 20);
            expect(player.getFood()).toBe(0);
            expect(player.getSaturation()).toBe(0);
        });

        it('caps saturation at the current food level, as vanilla does', () => {
            const { player } = fakePlayer();
            player.setFood(5);

            player.setSaturation(20);
            expect(player.getSaturation()).toBe(5);
        });
    });

    describe('exhaustion from movement', () => {
        it('costs 0.1 per meter sprinted', async () => {
            const { session, player } = fakePlayer();
            await session.setSprinting(true);

            await move(session, 40);

            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(4);
        });

        it('costs a tenth of that at a walk', async () => {
            const { session, player } = fakePlayer();

            await move(session, 40);

            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(0.4);
        });

        it('empties the bar over a long enough sprint', async () => {
            const { session, player } = fakePlayer();
            player.setFood(5);
            player.setSaturation(0);
            await session.setSprinting(true);

            for (let meters = 0; meters < 40 * 5; meters += 40) {
                await move(session, 41);
                await tick(session, 1, 1 + meters);
            }

            expect(player.getFood()).toBe(0);
        });

        it('charges nothing for a teleport', async () => {
            const { session, player } = fakePlayer();
            await session.setSprinting(true);

            await move(session, 40, 'teleport');

            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(0);
        });

        it('charges nothing for standing still', async () => {
            const { session, player } = fakePlayer();
            await session.setSprinting(true);

            const position = player.getPosition();
            await session.setPlayerPosition({ position: new Vector3(position.getX(), 64, 0) }, false);

            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(0);
        });

        it('charges nothing for falling', async () => {
            const { session, player } = fakePlayer();
            await session.setSprinting(true);

            await session.setPlayerPosition({ position: new Vector3(0, 60, 0) }, false);

            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(0);
        });

        it('costs more to jump while sprinting than to jump standing still', async () => {
            const { session: walking, player: walker } = fakePlayer();
            walking.inputs().playerJumped(walker);

            const { session: sprinting, player: sprinter } = fakePlayer();
            await sprinting.setSprinting(true);
            sprinting.inputs().playerJumped(sprinter);

            expect(walker.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(0.05);
            expect(sprinter.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(0.2);
        });

        it('leaves creative and spectator players alone', async () => {
            for (const gamemode of [Gametype.CREATIVE, Gametype.SPECTATOR]) {
                const { session, player } = fakePlayer();
                player.gamemode = gamemode;
                await session.setSprinting(true);

                await move(session, 100);

                expect(player.getFood()).toBe(20);
                expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBe(0);
            }
        });
    });

    describe('breath', () => {
        it('spends a tick of air per tick underwater, and stops breathing', async () => {
            const { session, player } = fakePlayer({ underwater: true });

            await tick(session, 40);

            expect(player.metadata.air).toBe(MAX_AIR_TICKS - 40);
            expect(player.metadata.breathing).toBe(false);
        });

        it('waits while its head is in a chunk that is not loaded, and loads none', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            await tick(session, 40);
            const world = session.getWorld();
            world.loadedBlockAt = () => undefined;
            world.getBlock = () => {
                throw new Error('the breath check loaded a chunk');
            };

            await tick(session, 40);

            expect(player.metadata.air).toBe(MAX_AIR_TICKS - 40);
            expect(player.metadata.breathing).toBe(false);
        });

        it('drowns once the air is gone, two half-hearts a second', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            // Without saturation, so a full food bar's fast heal does not offset the drowning.
            player.setSaturation(0);

            await tick(session, MAX_AIR_TICKS);
            expect(player.metadata.air).toBe(0);
            expect(player.getHealth()).toBe(20); // empty lungs, but not yet hurt

            await tick(session, 20);
            expect(player.getHealth()).toBe(18);

            await tick(session, 20);
            expect(player.getHealth()).toBe(16);
        });

        it('is hurt visibly, not just numerically', async () => {
            const { session, hurts } = fakePlayer({ underwater: true });

            await tick(session, UNTIL_DROWNED);

            expect(hurts).toContain('minecraft:drown');
        });

        it('refills, faster than it emptied, back on dry land', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            await tick(session, 100);
            const held = player.metadata.air;

            const { session: surfacing, player: surfaced } = fakePlayer();
            surfaced.metadata.setAir(held);
            await tick(surfacing, 10);

            expect(surfaced.metadata.air).toBeGreaterThan(held + 10);
            expect(surfaced.metadata.breathing).toBe(true);
        });

        it('never fills past a lungful', async () => {
            const { session, player } = fakePlayer();

            await tick(session, 100);

            expect(player.metadata.air).toBe(MAX_AIR_TICKS);
        });

        it('does not drown a creative player', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            player.gamemode = Gametype.CREATIVE;

            await tick(session, MAX_AIR_TICKS + 60);

            expect(player.metadata.air).toBe(MAX_AIR_TICKS);
            expect(player.getHealth()).toBe(20);
        });

        it('reports the bubbles without a packet per tick', async () => {
            const fake = fakePlayer({ underwater: true });
            const { sent } = fake;
            sent.length = 0;

            await replicatedTicks(fake, 100);

            const updates = sent.filter((packet) => packet instanceof SetActorDataPacket);
            expect(updates.length).toBeGreaterThan(0);
            expect(updates.length).toBeLessThan(20);
        });
    });

    describe('hunger, over time', () => {
        it('starves a player with an empty bar', async () => {
            const { session, player } = fakePlayer();
            player.setFood(0);

            await tick(session, 80, 1);

            expect(player.getHealth()).toBe(19);
        });

        it('heals a well-fed player, and charges them for it', async () => {
            const { session, player } = fakePlayer();
            // Short of full, so the four-second heal runs rather than a full bar's fast one.
            player.setFood(19);
            await session.getActor()?.setHealth(10);

            await tick(session, 81, 1);

            expect(player.getHealth()).toBe(11);
            // The heal costs 6 exhaustion, which the next tick spends: one point of saturation,
            // with 2 left over.
            expect(player.getSaturation()).toBe(4);
            expect(player.attributes.getValue(AttributeIds.PlayerExhaustion)).toBeCloseTo(2);
        });

        it('leaves the food of a player at full health alone', async () => {
            const { session, player } = fakePlayer();

            await tick(session, 200);

            expect(player.getFood()).toBe(20);
            expect(player.getSaturation()).toBe(5);
        });

        it('does not heal a hungry player', async () => {
            const { session, player } = fakePlayer();
            player.setFood(10);
            await session.getActor()?.setHealth(10);

            await tick(session, 200);

            expect(player.getHealth()).toBe(10);
        });
    });

    describe('status effects', () => {
        const give = (session: PlayerSession, id: string, durationTicks: number, amplifier = 0) =>
            session.getActor()?.addStatusEffect({ id, durationTicks, amplifier }, false);

        it('restores health at once for instant health, scaled by level', async () => {
            const { session, player } = fakePlayer();
            await session.getActor()?.setHealth(4);

            give(session, 'minecraft:instant_health', 1, 1);
            await tick(session, 1);

            expect(player.getHealth()).toBe(12);
            expect(session.getActor()?.getStatusEffect('minecraft:instant_health')).toBeUndefined();
        });

        it('applies an instant effect once however long it was given for', async () => {
            const { session, player } = fakePlayer();
            await session.getActor()?.setHealth(1);

            give(session, 'minecraft:instant_health', 20 * 30, 0);
            await tick(session, 5);

            expect(player.getHealth()).toBe(5);
        });

        it('heals over time with regeneration, then stops when it runs out', async () => {
            const { session, player } = fakePlayer();
            // Not fed enough to heal on its own, so only the effect can.
            player.setFood(10);
            await session.getActor()?.setHealth(10);

            give(session, 'minecraft:regeneration', 100, 0);
            await tick(session, 100);

            expect(player.getHealth()).toBe(12);
            expect(session.getActor()?.getStatusEffect('minecraft:regeneration')).toBeUndefined();
        });

        it('poisons the player down to half a heart and no further', async () => {
            const { session, player } = fakePlayer();
            player.setFood(10);
            await session.getActor()?.setHealth(3);

            give(session, 'minecraft:poison', 20 * 20, 0);
            await tick(session, 20 * 20);

            expect(player.getHealth()).toBe(1);
            expect(player.getHealth() > 0).toBe(true);
        });

        it('kills with wither', async () => {
            const { session, player } = fakePlayer();
            player.setFood(10);
            await session.getActor()?.setHealth(2);

            give(session, 'minecraft:wither', 200, 0);
            await tick(session, 200);

            expect(player.getHealth() > 0).toBe(false);
        });

        it('drains food faster while hunger is on', async () => {
            const { session, player } = fakePlayer();

            // 0.005 a tick for a minute is 6 exhaustion, which costs a point of saturation.
            give(session, 'minecraft:hunger', 1200, 0);
            await tick(session, 1200);

            expect(player.getFood() + player.getSaturation()).toBeLessThan(40);
        });

        it('feeds the player with saturation', async () => {
            const { session, player } = fakePlayer();
            player.setFood(4);
            player.setSaturation(0);

            give(session, 'minecraft:saturation', 1, 1);
            await tick(session, 1);

            expect(player.getFood()).toBe(6);
            expect(player.getSaturation()).toBe(4);
        });

        it('still expires an effect that does nothing on the server', async () => {
            const { session } = fakePlayer();

            give(session, 'minecraft:speed', 5, 0);
            await tick(session, 5);

            expect(session.getActor()?.getStatusEffect('minecraft:speed')).toBeUndefined();
        });
    });

    describe('death', () => {
        it('announces it, and says how', async () => {
            const { session, player, events, deaths } = fakePlayer({ underwater: true });
            // Fed enough not to starve, not enough to heal back through the drowning.
            player.setFood(10);
            await session.getActor()?.setHealth(1);

            await tick(session, UNTIL_DROWNED);

            expect(player.getHealth() > 0).toBe(false);
            expect(deaths[0]).toBe('dying');
            // The message goes out after the death's sends, which nothing here awaits.
            await expect
                .poll(() =>
                    events
                        .find(([name]) => name === 'chat')?.[1]
                        .getChat()
                        .getMessage()
                )
                .toBe('%death.attack.drown');
        });

        it('stops taking damage once dead', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            player.setFood(10);
            await session.getActor()?.setHealth(1);

            await tick(session, MAX_AIR_TICKS + 200);

            expect(player.getHealth()).toBe(0);
        });

        it('comes back whole, at the spawn', async () => {
            const { session, player } = fakePlayer({ underwater: true });
            player.setFood(3);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);

            session.requestRespawn();

            session.getServer().getRespawnRequests().admit();

            expect(player.getHealth()).toBe(20);
            expect(player.getFood()).toBe(20);
            expect(player.metadata.air).toBe(MAX_AIR_TICKS);
            expect(player.metadata.breathing).toBe(true);
            // Where the `ReadyToSpawn` put the client: the spawn block's corner, the eyes 1.62
            // above it, as a Bedrock Dedicated Server says.
            const position = player.getPosition();
            expect({ x: position.getX(), y: position.getY(), z: position.getZ() }).toEqual({
                x: 0,
                y: 64 + EYE_HEIGHT,
                z: 0
            });
        });

        it('drops the inventory, armor and off hand where the player died, without keepInventory', async () => {
            const { session, player, dropped } = fakePlayer({ underwater: true, gameRules: { keepinventory: false } });
            const inventory = player.getInventory();
            inventory.container('inventory').set(3, new Item({ name: 'minecraft:stone', count: 5 }));
            inventory.container('armor').set(0, new Item({ name: 'minecraft:iron_helmet', count: 1 }));
            inventory.container('offhand').set(0, new Item({ name: 'minecraft:torch', count: 2 }));
            inventory.container('inventory').set(
                4,
                new Item({ name: 'minecraft:diamond_sword' })
                    .withEnchantments({
                        'minecraft:vanishing_curse': 1
                    })
                    .withCount(1)
            );
            inventory.container('cursor').set(0, new Item({ name: 'minecraft:apple' }));
            player.getCraftingInput().set(0, new Item({ name: 'minecraft:oak_planks' }));
            player.setFood(10);
            await session.getActor()?.setHealth(1);

            await tick(session, UNTIL_DROWNED);

            // The cursed sword is destroyed rather than dropped. The cursor and the crafting grid
            // go too, or a later close would hand them back.
            expect(dropped.map((item) => [item.getName(), item.count])).toEqual([
                ['minecraft:stone', 5],
                ['minecraft:iron_helmet', 1],
                ['minecraft:torch', 2],
                ['minecraft:apple', 1],
                ['minecraft:oak_planks', 1]
            ]);
            expect(inventory.container('cursor').get(0)).toBeNull();
            expect(player.getCraftingInput().isEmpty()).toBe(true);
            expect(inventory.container('inventory').get(3)).toBeNull();
            expect(inventory.container('inventory').get(4)).toBeNull();
            expect(inventory.container('armor').get(0)).toBeNull();
            expect(inventory.container('offhand').get(0)).toBeNull();
        });

        it('keeps the inventory and experience through a death with keepInventory', async () => {
            const { session, player, dropped } = fakePlayer({ underwater: true, gameRules: { keepinventory: true } });
            player
                .getInventory()
                .container('inventory')
                .set(3, new Item({ name: 'minecraft:stone', count: 5 }));
            player.getExperience().setLevel(12);
            player.setFood(10);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);

            session.requestRespawn();
            session.getServer().getRespawnRequests().admit();

            expect(dropped).toEqual([]);
            expect(player.getInventory().container('inventory').get(3)?.getAmount()).toBe(5);
            expect(player.getExperience().getLevel()).toBe(12);
        });

        it('keeps what the rule said at the death, though it changes before the respawn', async () => {
            const gameRules: Record<string, boolean> = { keepinventory: true };
            const { session, player, dropped } = fakePlayer({ underwater: true, gameRules });
            player.getExperience().setLevel(12);
            player.setFood(10);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);

            gameRules.keepinventory = false;
            session.requestRespawn();
            session.getServer().getRespawnRequests().admit();

            expect(dropped).toEqual([]);
            expect(player.getExperience().getLevel()).toBe(12);
        });

        it('loses the experience through a death without keepInventory', async () => {
            const { session, player } = fakePlayer({ underwater: true, gameRules: { keepinventory: false } });
            player.getExperience().setLevel(12);
            player.setFood(10);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);

            session.requestRespawn();
            session.getServer().getRespawnRequests().admit();

            expect(player.getExperience().getLevel()).toBe(0);
        });

        it('tells the client it is alive again as a Bedrock server does, without moving it', async () => {
            const { session, player, sent } = fakePlayer({ underwater: true });
            player.setFood(10);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);
            sent.length = 0;

            session.requestRespawn();

            session.getServer().getRespawnRequests().admit();

            expect(sent.map((packet) => packet.constructor.name)).toEqual([
                'ActorEventPacket',
                'SetHealthPacket',
                'UpdateAttributesPacket',
                'SetActorDataPacket'
            ]);
            expect(sent[0]).toMatchObject({ runtimeEntityId: player.getRuntimeId(), event: ActorEvent.SPAWN_ALIVE });
            expect(sent[1]?.getPacketData()).toMatchObject({ health: 20 });
        });

        it('leaves a living player as they are', async () => {
            const { session, player } = fakePlayer();
            await session.getActor()?.setHealth(7);

            session.requestRespawn();

            session.getServer().getRespawnRequests().admit();

            expect(player.getHealth()).toBe(7);
        });

        it('tells nobody of a death whose blow was undone, and asks for no respawn', async () => {
            // The death's sends and its respawn search are not in the log, so they wait for the
            // unit that killed the player to keep its writes.
            const { session, player, sent, events, live, respawnRequests } = fakePlayer();
            const { store } = live.runtime;

            store.beginTick();
            const outcome = store.unit(() => {
                void session.getActor()?.setHealth(0);
                throw new Error('the rest of the unit failed');
            });
            store.sealTick();
            await new Promise((resolve) => setImmediate(resolve));

            expect(outcome.failed).toBe(true);
            expect(player.getHealth()).toBe(20);
            expect(sent).toEqual([]);
            expect(events.filter(([name]) => name === 'chat')).toEqual([]);
            expect(respawnRequests.size).toBe(0);
        });

        it('tells of a death once the unit that killed the player has kept its writes', async () => {
            const { session, sent, events, live, respawnRequests } = fakePlayer();
            const { store } = live.runtime;

            let inside = -1;
            store.beginTick();
            const outcome = store.unit(() => {
                void session.getActor()?.setHealth(0);
                inside = respawnRequests.size;
            });
            store.sealTick();
            await new Promise((resolve) => setImmediate(resolve));

            expect(outcome.failed).toBe(false);
            // Not inside the unit, whose rest could still have thrown.
            expect(inside).toBe(0);
            expect(respawnRequests.size).toBe(1);
            expect(sent.filter((packet) => packet instanceof UpdateAttributesPacket)).toHaveLength(1);
            expect(events.filter(([name]) => name === 'chat')).toHaveLength(1);
        });

        it('says where the player will come back at the input step after the death, not inside it', async () => {
            const { session, sent } = fakePlayer();

            await session.getActor()?.setHealth(0);
            expect(sent.filter((packet) => packet instanceof RespawnPacket)).toHaveLength(0);
            expect(session.getServer().getRespawnRequests().size).toBe(1);

            session.getServer().getRespawnRequests().admit();
            expect(sent.filter((packet) => packet instanceof RespawnPacket)).toHaveLength(1);
        });

        it('says where the player will come back', async () => {
            // The client will not even offer the respawn button until it knows, which is what
            // left a death screen stuck on "Respawning".
            const { session, player, sent } = fakePlayer({ underwater: true });
            // Fed, and regeneration would heal them faster than drowning kills.
            player.setFood(10);
            await session.getActor()?.setHealth(1);

            await tick(session, UNTIL_DROWNED);

            const respawns = sent.filter((packet) => packet instanceof RespawnPacket);
            expect(respawns).toHaveLength(1);
            // As a Bedrock Dedicated Server sends it: the eyes over the spawn block's center, at
            // the spawn's own height, and runtime id 0.
            expect(respawns[0]?.getPacketData()).toMatchObject({
                state: PlayerRespawnState.SEARCHING_FOR_SPAWN,
                position: { x: 0.5, y: 64 + EYE_HEIGHT, z: 0.5 },
                runtimeEntityId: 0n
            });
        });

        it('tells the dying client why, for its death screen, before the respawn', async () => {
            // The same key and parameters as the chat line, minus the `%` the chat packet wants:
            // `DeathInfo` takes the bare key, ahead of the `Respawn`, as every pinned server sends it.
            const { session, player, sent } = fakePlayer({ underwater: true });
            player.setFood(10);
            await session.getActor()?.setHealth(1);

            await tick(session, UNTIL_DROWNED);

            const deaths = sent.filter((packet) => packet instanceof DeathInfoPacket);
            expect(deaths).toHaveLength(1);
            expect(deaths[0]?.getPacketData()?.cause).toBe('death.attack.drown');
            expect(deaths[0]?.getPacketData()?.messages).toEqual(['Tester']);
            expect(sent.indexOf(deaths[0])).toBeLessThan(sent.findIndex((packet) => packet instanceof RespawnPacket));
        });

        it('sends no respawn packet when the button is pressed', async () => {
            // That packet is the answer to the client's own `ClientReadyToSpawn`, and
            // belongs to `RespawnHandler`. Sent here it arrives a step early, and the client
            // never leaves its screen.
            const { session, player, sent } = fakePlayer({ underwater: true });
            player.setFood(10);
            await session.getActor()?.setHealth(1);
            await tick(session, UNTIL_DROWNED);
            sent.length = 0;

            session.requestRespawn();

            session.getServer().getRespawnRequests().admit();

            expect(sent.filter((packet) => packet instanceof RespawnPacket)).toHaveLength(0);
        });
    });

    describe('respawn point across dimensions', () => {
        /**
         * A Nether world of named blocks, everything else air, in the same level as the player's.
         * Given `store`, a player who arrives enters that world's entity store, so it can be
         * revived there.
         */
        const netherOf = (blocks: Readonly<Record<string, string>>, level: () => Level, store?: () => World) => {
            const nameAt = (x: number, y: number, z: number) => blocks[`${x},${y},${z}`] ?? 'minecraft:air';
            return stub<World>({
                getName: () => 'nether',
                getLevel: level,
                getDimension: () => Dimensions.Nether,
                getSeaLevel: () => 32,
                getWorldBorder: () => new WorldBorder(),
                getSpawnPosition: async () => new Vector3(8, 70, -3),
                getKnownSpawnPosition: () => new Vector3(8, 70, -3),
                addPlayer: async (arriving) => void (await store?.().addPlayer(arriving)),
                dataEntities: () => store!().dataEntities(),
                broadcastMove: async () => {},
                // Every chunk is in memory.
                loadedBlockAt: (x, y, z) => ({ name: nameAt(x, y, z), states: {} }),
                loadedBlock: (x, y, z) => stub<Block>({ isSolid: () => nameAt(x, y, z) !== 'minecraft:air' })
            });
        };

        it('resolves the point in the world it was set in, through the level, rather than refusing it', async () => {
            // Java's `findRespawnPositionAndUseSpawnBlock` looks the level up by the spawn's
            // dimension and resolves there. The old rule, "only the world the player died in",
            // sent a Nether death with an Overworld bed to the Nether's world spawn.
            let level: Level | undefined;
            const nether = netherOf({ '10,64,10': 'minecraft:respawn_anchor' }, () => level!);
            const fake = fakePlayer({ worlds: [nether] });
            level = fake.level;
            fake.player.setSpawnPoint({ x: 10, y: 64, z: 10, dimension: 'minecraft:nether' });

            const point = await respawnPointOf(fake.session);

            expect(point.world).toBe(nether);
            // Beside the anchor, in the first free column around it, as in one world.
            expect(point.block).toEqual(new Vector3(10, 64, 11));
            expect(point.eyes).toEqual(new Vector3(10, 64 + EYE_HEIGHT, 11));
        });

        it("falls back to the default level's Overworld spawn when the bed in another dimension is gone", async () => {
            let level: Level | undefined;
            const nether = netherOf({}, () => level!);
            const fake = fakePlayer({ worlds: [nether] });
            level = fake.level;
            fake.session.setWorld(nether);
            fake.travel.admit();
            // The fake Overworld is all air, so nothing stands where the bed was.
            fake.player.setSpawnPoint({ x: 10, y: 64, z: 10, dimension: 'minecraft:overworld' });

            const point = await respawnPointOf(fake.session);

            expect(point.world).toBe(fake.world);
            expect(point.block).toEqual(new Vector3(0, 64, 0));
            // Cleared, so the next death goes straight there.
            expect(fake.player.getSpawnPoint()).toBeUndefined();
        });

        it("comes back at the default level's Overworld spawn after a Nether death with no point of its own", async () => {
            let level: Level | undefined;
            const nether = netherOf({}, () => level!);
            const fake = fakePlayer({ worlds: [nether] });
            level = fake.level;
            fake.session.setWorld(nether);
            fake.travel.admit();

            const point = await respawnPointOf(fake.session);

            expect(point.world).toBe(fake.world);
            expect(point.block).toEqual(new Vector3(0, 64, 0));
        });

        it('comes back in the level it died in, not the entry level, when it has no spawn point', async () => {
            const { session, server } = fakePlayer();
            // The entry level is a different world than the one the player died in.
            const entryWorld = stub<World>({ getDimension: () => Dimensions.TheEnd });
            vi.spyOn(server, 'getWorldManager').mockReturnValue(
                stub<WorldManager>({ getEntryWorld: () => entryWorld, recordTransfer: () => {} })
            );

            // A death's respawn search answers with the world spawn of the level the player is in.
            const level = session.getWorld().getLevel();
            const answer: RespawnAnswer = {
                player: 'tester',
                spawn: 'world',
                dimension: session.getWorld().getDimension().id,
                announced: { x: 0, y: 64 + EYE_HEIGHT, z: 0 },
                block: { x: 0, y: 64, z: 0 },
                eyes: { x: 0, y: 64 + EYE_HEIGHT, z: 0 },
                spawnPointLost: false,
                spawnPoint: undefined
            };
            vi.spyOn(level.getRespawnSearch(), 'attempt').mockReturnValue({ kind: 'answer', answer });

            const point = session.attemptRespawnPoint();

            expect(point).toBeDefined();
            expect(point!.world).toBe(session.getWorld());
            expect(point!.world).not.toBe(entryWorld);
        });

        it('spawns a Java client again in the dimension its respawn point is in, and tells it where it stands', async () => {
            let level: Level | undefined;
            const nether = netherOf(
                { '10,64,10': 'minecraft:respawn_anchor' },
                () => level!,
                () => fake.world
            );
            const java: { name: string; value: unknown }[] = [];
            const fake = fakePlayer({
                worlds: [nether],
                java: (definition, value) => void java.push({ name: definition.name, value })
            });
            level = fake.level;
            fake.player.setSpawnPoint({ x: 10, y: 64, z: 10, dimension: 'minecraft:nether' });
            await fake.session.getActor()?.setHealth(0);
            java.length = 0;

            fake.session.requestRespawn();
            fake.session.getServer().getRespawnRequests().admit();

            expect(fake.session.getWorld()).toBe(nether);
            const respawns = java.filter(({ name }) => name === 'Respawn');
            expect(respawns).toHaveLength(1);
            expect(respawns[0]?.value).toMatchObject({ dimension: 'minecraft:the_nether', dataToKeep: 0 });
            const respawn = java.indexOf(respawns[0]!);
            const position = java.findLastIndex(({ name }) => name === 'Synchronize Player Position');
            expect(position).toBeGreaterThan(respawn);
            // Beside the anchor, as `respawnPointOf` finds it.
            expect(java[position]?.value).toMatchObject({ x: 10, y: 64, z: 11 });
        });
    });

    describe('mining', () => {
        const mining: BlockMining = {
            position: new Vector3(2, 57, 16),
            face: 5,
            runtimeId: 1,
            progressPerTick: 5461,
            breakTicks: 12,
            startedAt: 0
        };
        const elsewhere = () =>
            stub<World>({
                getName: () => 'other',
                addPlayer: async () => {},
                broadcastMove: async () => {},
                getSpawnPosition: async () => new Vector3(0, 64, 0),
                getKnownSpawnPosition: () => new Vector3(0, 64, 0),
                getDimension: () => Dimensions.Nether,
                getSeaLevel: () => 32,
                getWorldBorder: () => new WorldBorder(),
                // A level object of its own: the move counts as one between levels.
                getLevel: () => stub<Level>({})
            });

        it.each([
            ['disconnects', (session: PlayerSession) => session.leave()],
            ['changes game mode', (session: PlayerSession) => session.setGamemode(Gametype.CREATIVE)],
            [
                'changes world',
                async (session: PlayerSession, travel: DimensionTravel) => {
                    session.setWorld(elsewhere());
                    travel.admit();
                }
            ]
        ])('stops the cracks when the player %s, rather than sending them every tick for good', async (_, end) => {
            const { session, player, stopped, travel } = fakePlayer();
            player.gamemode = Gametype.SURVIVAL;
            session.inputs().setPlayerMining(player, playerMiningOf(mining));

            await end(session, travel);

            expect(stopped).toEqual([mining.position]);
            expect(blockMiningOf(player.getComponents().get('mining.block'))).toBeNull();
        });

        it('keeps mining through a game mode set to the one the player is in', async () => {
            const { session, player, stopped } = fakePlayer();
            player.gamemode = Gametype.SURVIVAL;
            session.inputs().setPlayerMining(player, playerMiningOf(mining));

            await session.setGamemode(Gametype.SURVIVAL);

            expect(stopped).toEqual([]);
            expect(blockMiningOf(player.getComponents().get('mining.block'))).toEqual(mining);
        });
    });

    describe('portal delays', () => {
        it('holds a survival player in a nether portal for 80 ticks and a creative one for none', () => {
            const { session, player } = fakePlayer();
            const nether = PORTALS['minecraft:portal']!;

            expect(session.getActor()!.getPortalTransitionTicks(nether)).toBe(80);
            expect(session.getActor()!.getPortalTransitionTicks()).toBe(80);

            player.gamemode = Gametype.CREATIVE;
            expect(session.getActor()!.getPortalTransitionTicks(nether)).toBe(0);
            expect(session.getActor()!.getPortalTransitionTicks()).toBe(0);
        });

        it('sends a player through an end portal on the first tick in any game mode', () => {
            const { session, player } = fakePlayer();
            const end = PORTALS['minecraft:end_portal']!;

            expect(session.getActor()!.getPortalTransitionTicks(end)).toBe(0);
            player.gamemode = Gametype.CREATIVE;
            expect(session.getActor()!.getPortalTransitionTicks(end)).toBe(0);
        });

        it('waits 10 ticks after a dimension change, not the 300 a mob does', () => {
            const { player } = fakePlayer();

            player.setPortalCooldown(PORTAL_COOLDOWN_TICKS.player);

            expect(player.getPortalCooldown()).toBe(10);
        });
    });

    describe('setWorld', () => {
        const nether = () =>
            stub<World>({
                getName: () => 'other',
                addPlayer: async () => {},
                broadcastMove: async () => {},
                getSpawnPosition: async () => new Vector3(8.5, 70, -3.5),
                getKnownSpawnPosition: () => new Vector3(8.5, 70, -3.5),
                getDimension: () => Dimensions.Nether,
                getSeaLevel: () => 32,
                getWorldBorder: () => new WorldBorder(),
                // A level object of its own: the move counts as one between levels.
                getLevel: () => stub<Level>({})
            });

        it('takes the old world entities off the client before the dimension change', async () => {
            // The client keeps rendering what it was never told to remove. Changing dimension
            // does not clear it, so every mob from the old world has to be despawned by hand.
            const { session, player, sent, travel } = fakePlayer();
            session['viewDistance'] = 10;

            // Runtime ids come from one counter for the whole file, so a fixed id would sooner or
            // later be the player's own.
            const mobId = player.getRuntimeId() + 1_000_000n;
            const mob = stub<ShownEntity>({
                getRuntimeId: () => mobId,
                getPosition: () => new Position(4, 64, 4, session.getWorld()),
                getTrackingRange: () => 8,
                spawnTo: async () => {}
            });
            await session.considerEntity(mob);
            expect(session.tracks(mobId)).toBe(true);
            sent.length = 0;

            const target = nether();
            session.setWorld(target);
            // A message: the change runs at the next input step.
            expect(session.getWorld()).not.toBe(target);
            travel.admit();

            const removal = sent.findIndex(
                (packet) => packet instanceof RemoveActorPacket && packet.uniqueEntityId === mobId
            );
            const dimensionChange = sent.findIndex((packet) => packet instanceof ChangeDimensionPacket);
            expect(removal).toBeGreaterThanOrEqual(0);
            expect(dimensionChange).toBeGreaterThan(removal);
            expect(session.tracks(mobId)).toBe(false);
            expect(session.getWorld()).toBe(target);
        });

        it("arrives at the new world's spawn, facing the way the player was", async () => {
            // The session does the change; this only chooses the arrival. A caller with a
            // destination of its own, such as a teleport, moves the player again afterwards.
            const { session, player, sent, travel } = fakePlayer();
            await session.setPlayerPosition(
                { position: player.getPosition(), yaw: 45, pitch: -10, type: 'teleport' },
                false
            );

            session.setWorld(nether());
            expect(travel.admit()).toBe(1);

            // The stored spawn is the block under a joining player's feet, so the feet go one
            // block up, centered, and the eyes the client is told about are 1.62 above that.
            const change = sent.find((packet) => packet instanceof ChangeDimensionPacket);
            expect(change?.getPacketData()?.position).toEqual({ x: 8.5, y: 71 + EYE_HEIGHT, z: -3.5 });
            expect(change?.getPacketData()?.dimension).toBe(Dimensions.Nether.bedrockId);
            expect(player.getPosition().getX()).toBe(8.5);
            expect(player.getFeetY()).toBeCloseTo(71);
            expect(player.yaw).toBe(45);
            expect(player.pitch).toBe(-10);
            expect(session.pendingDimensionChange()).toBeDefined();
        });
    });

    describe('the void', () => {
        /** Puts the player's eyes at `y`; their feet are `EYE_HEIGHT` lower. */
        const fallTo = async (session: PlayerSession, y: number) =>
            session.setPlayerPosition({ position: new Vector3(0, y, 0), type: 'normal' }, false);

        it('hurts a player four half-hearts every half second once 64 blocks under the floor', async () => {
            const { session, player } = fakePlayer();
            // Without saturation, so a full food bar's fast heal does not offset the void.
            player.setSaturation(0);
            await fallTo(session, -200);

            await tick(session, 9);
            expect(player.getHealth()).toBe(20);

            await tick(session, 1, 10);
            expect(player.getHealth()).toBe(16);

            await tick(session, 10, 11);
            expect(player.getHealth()).toBe(12);
        });

        it('leaves a player alone just above the depth', async () => {
            const { session, player } = fakePlayer();
            // The Overworld floor is -64, so the void begins at -128; feet at -127.
            await fallTo(session, -127 + EYE_HEIGHT);

            await tick(session, 20);

            expect(player.getHealth()).toBe(20);
        });

        it('reaches a creative player, whom nothing else can hurt', async () => {
            const { session, player } = fakePlayer();
            player.gamemode = Gametype.CREATIVE;
            await fallTo(session, -200);

            await tick(session, 10);

            expect(player.getHealth()).toBe(16);
        });

        it('passes a spectator by', async () => {
            const { session, player } = fakePlayer();
            player.gamemode = Gametype.SPECTATOR;
            await fallTo(session, -200);

            await tick(session, 20);

            expect(player.getHealth()).toBe(20);
        });

        it('kills, and says the player fell out of the world', async () => {
            const { session, player, sent } = fakePlayer();
            player.setSaturation(0);
            await fallTo(session, -200);

            await tick(session, 50);
            // The next input step, which sends the respawn answer and the death screen's cause.
            session.getServer().getRespawnRequests().admit();

            expect(player.getHealth() > 0).toBe(false);
            const death = sent.find((packet) => packet instanceof DeathInfoPacket);
            expect(death?.getPacketData()?.cause).toBe('death.attack.outOfWorld');
        });
    });

    describe('syncing', () => {
        it('sends what changed, and only what changed', async () => {
            const { session, sent } = fakePlayer();
            await session.setSprinting(true);
            await session.sendAttributes();
            sent.length = 0;

            await move(session, 40);
            await session.getActor()?.update(1);

            const packets = sent.filter((packet) => packet instanceof UpdateAttributesPacket);
            expect(packets).toHaveLength(1);
            // The exhaustion is spent by the store's next tick, so only the counter changed.
            expect(packets[0]?.attributes.map((attribute) => attribute.getName())).toEqual([
                AttributeIds.PlayerExhaustion
            ]);
        });

        it('sends a change again when the send of it failed', async () => {
            const { session, player, sent } = fakePlayer();
            await session.sendAttributes();
            player.attributes.setValue(AttributeIds.PlayerExhaustion, 1);
            sent.length = 0;

            vi.spyOn(session.getConnection(), 'sendDataPacket').mockRejectedValueOnce(new Error('framing failed'));
            await expect(session.syncAttributes()).rejects.toThrow('framing failed');
            await session.syncAttributes();

            expect(sent.filter((packet) => packet instanceof UpdateAttributesPacket)).toHaveLength(1);
        });

        it('says nothing when nothing moved', async () => {
            const { session, sent } = fakePlayer();
            await session.sendAttributes();
            sent.length = 0;

            await session.getActor()?.update(1);

            expect(sent.filter((packet) => packet instanceof UpdateAttributesPacket)).toHaveLength(0);
        });
    });
});
