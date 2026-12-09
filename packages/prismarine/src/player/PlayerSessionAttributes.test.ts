import { describe, expect, it } from 'vitest';

import { Attribute, AttributeIds, Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { ShownActor } from '../world/ShownActor';
import { stub } from '../testing/stub.test.helper';
import type UpdateAttributesPacket from '@jsprismarine/protocol/bedrock/packet/UpdateAttributesPacket';
import { BedrockPresenter } from '../editions/bedrock/presenter/BedrockPresenter';
import PlayerSession from './PlayerSession';
import type { SessionPresenter, ShownVitals } from './presenter/SessionPresenter';
import type { SessionPlayer } from './sessionPlayers';
import { sessionPlayerFields } from '../testing/playerSession.test.helper';
import type { StatusEffect } from '../entity/StatusEffect';

/**
 * The `Tick` of an `UpdateAttributesPacket` is a `PlayerInputTick`. The docs want the tick of
 * the last `PlayerAuthInputPacket` the server handled when the attributes are the receiving
 * player's, and zero for any other entity. The server's own tick counter is neither, and the
 * client cannot match it against its input history.
 */

const health = () => new Attribute({ name: AttributeIds.Health, min: 0, max: 20, def: 20, value: 7 });

/** A session with the connection replaced, so the packets that go out can be inspected. */
const attributeSession = (effects: readonly StatusEffect[] = []) => {
    const sent: UpdateAttributesPacket[] = [];
    const cold = { frost: 0 };
    const player = stub<ShownActor & SessionPlayer>({
        getRuntimeId: () => 1n,
        attributes: new Attributes(Attributes.getPlayerDefaults()),
        getStatusEffects: () => effects,
        isSprinting: () => false,
        getFrost: () => cold.frost
    });
    const connection = { sendDataPacket: async (packet: UpdateAttributesPacket) => void sent.push(packet) };
    // The Bedrock presenter stamps the session's last input tick, as a session builds it with.
    const session: PlayerSession = Object.assign(Object.create(PlayerSession.prototype), {
        connection,
        ...sessionPlayerFields(player, 1n),
        presenter: new BedrockPresenter(connection, undefined, {
            runtimeId: 1n,
            lastInputTick: () => session.getLastInputTick()
        }),
        lastInputTick: 0n
    });

    return { session, sent, player, cold };
};

describe('network', () => {
    describe('PlayerSession attributes', () => {
        it('sends a zero tick before the client has sent any input', async () => {
            const { session, sent, player } = attributeSession();

            await session.sendAttributesFor(player, [health()]);

            expect(sent).toHaveLength(1);
            expect(sent[0]?.tick).toBe(0n);
            expect(sent[0]?.runtimeEntityId).toBe(1n);
        });

        it("carries the client's last input tick for the player's own attributes", async () => {
            const { session, sent, player } = attributeSession();

            session.recordInputTick(41n);
            session.recordInputTick(42n);
            await session.sendAttributesFor(player, [health()]);

            expect(sent[0]?.tick).toBe(42n);
        });

        it('does not wind the tick back for an input that arrives out of order', async () => {
            const { session, sent, player } = attributeSession();

            session.recordInputTick(42n);
            session.recordInputTick(40n);
            await session.sendAttributesFor(player, [health()]);

            expect(sent[0]?.tick).toBe(42n);
        });

        it("sends a zero tick for another entity's attributes", async () => {
            const { session, sent } = attributeSession();
            const zombie = stub<ShownActor>({ getRuntimeId: () => 9n });

            session.recordInputTick(42n);
            await session.sendAttributesFor(zombie, [health()]);

            expect(sent[0]?.runtimeEntityId).toBe(9n);
            expect(sent[0]?.tick).toBe(0n);
        });

        it('sends nothing for an empty list', async () => {
            const { session, sent, player } = attributeSession();

            await session.sendAttributesFor(player, []);

            expect(sent).toHaveLength(0);
        });

        it("sends the player's own movement with its Speed applied, and keeps the base", async () => {
            const speed: StatusEffect = {
                id: 'minecraft:speed',
                amplifier: 1,
                durationTicks: 600,
                ambient: false,
                showParticles: true,
                showIcon: true
            };
            const { session, sent, player } = attributeSession([speed]);
            const movement = player.attributes.getAttribute(AttributeIds.Movement);
            if (movement === null) throw new Error('a player has a movement attribute');

            await session.sendAttributesFor(player, [movement]);
            await session.sendMovementAfter(speed, 'remove');

            const [boosted, cleared] = sent.map((packet) => packet.attributes[0]);
            expect(boosted?.getValue()).toBeCloseTo(movement.getValue() * 1.4);
            expect(boosted?.getModifiers().map(({ name }) => name)).toEqual(['MovementSpeed']);
            expect(cleared?.getValue()).toBe(movement.getValue());
            expect(cleared?.getModifiers()).toEqual([]);
            expect(movement.getModifiers()).toEqual([]);
        });

        it("sends the movement again when powder snow's slowdown changes, and not while it holds", async () => {
            const { session, sent, player, cold } = attributeSession();
            // The sync sends to the player as the world shows it, which is the stub here.
            Object.assign(session, { shown: () => player });
            const movement = player.attributes.getAttribute(AttributeIds.Movement);
            if (movement === null) throw new Error('a player has a movement attribute');
            player.attributes.clearDirty();

            cold.frost = Math.fround(-0.025);
            await session.syncAttributes();
            await session.syncAttributes();
            cold.frost = 0;
            await session.syncAttributes();

            const shown = sent.map((packet) => packet.attributes.find((a) => a.getName() === AttributeIds.Movement));
            expect(shown).toHaveLength(2);
            expect(shown[0]?.getValue()).toBeCloseTo(movement.getValue() - 0.025);
            expect(shown[0]?.getModifiers().map(({ name }) => name)).toEqual(['PowderSnow']);
            expect(shown[1]?.getValue()).toBe(movement.getValue());
            expect(movement.getValue()).toBe(0.1);
        });

        it('shows a client of another edition its own vitals when one changes, and nothing else', async () => {
            const shown: ShownVitals[] = [];
            const attributes = new Attributes(Attributes.getPlayerDefaults());
            attributes.setValue(AttributeIds.Health, 7);
            const player = stub<ShownActor & SessionPlayer>({
                getRuntimeId: () => 1n,
                attributes,
                getStatusEffects: () => [],
                isSprinting: () => false,
                getFrost: () => 0
            });
            const session: PlayerSession = Object.assign(Object.create(PlayerSession.prototype), {
                connection: { sendDataPacket: async () => {} },
                ...sessionPlayerFields(player, 1n),
                presenter: stub<SessionPresenter>({
                    edition: 'java',
                    showAttributes: async () => {},
                    showVitals: async (vitals) => void shown.push(vitals)
                }),
                lastInputTick: 0n
            });

            await session.sendAttributesFor(player, [health()]);
            await session.sendAttributesFor(stub<ShownActor>({ getRuntimeId: () => 2n }), [health()]);
            await session.sendAttributesFor(
                player,
                attributes.getAttributes().filter((a) => a.getName() === AttributeIds.Movement)
            );

            expect(shown).toEqual([{ health: 7, food: 20, saturation: 5 }]);
        });
    });
});
