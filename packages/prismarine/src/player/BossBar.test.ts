import BossEventPacket, {
    BossBarColor,
    BossBarOverlay,
    BossEventUpdateType
} from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { decodeJavaPacket, encodeJavaPacket, readJavaPacketId } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    BossEvent,
    JavaBossBarColor,
    JavaBossBarOverlay,
    JavaBossEventOperation
} from '@jsprismarine/protocol/java/packet/play';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { describe, expect, it } from 'vitest';

import { fakePlayer } from '../testing/fakePlayer.test.helper';
import { BossBar } from './BossBar';

/** The boss events among everything a fake connection captured, in send order. */
const bossEvents = (sent: unknown[]) => sent.filter((packet) => packet instanceof BossEventPacket);

/** A dragon-shaped bar with no default left in place, so every asserted field is deliberate. */
const dragonBar = () =>
    new BossBar({
        actorUniqueId: 42n,
        name: 'Ender Dragon',
        color: BossBarColor.Red,
        overlay: BossBarOverlay.Notched10
    });

describe('BossBar', () => {
    it('shows the bar on addPlayer with its actor, title, percent, color and overlay', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();

        await bar.setPercent(0.5);
        await bar.addPlayer(session);

        const events = bossEvents(sent);
        expect(events).toHaveLength(1);
        expect(events[0]?.eventType).toBe(BossEventUpdateType.Add);
        expect(events[0]?.targetActorId).toBe(42n);
        expect(events[0]?.name).toBe('Ender Dragon');
        expect(events[0]?.filteredName).toBe('');
        expect(events[0]?.healthPercent).toBe(0.5);
        expect(events[0]?.color).toBe(BossBarColor.Red);
        expect(events[0]?.overlay).toBe(BossBarOverlay.Notched10);
        expect(bar.players()).toEqual([session]);
    });

    it('recolors the bar with a Remove and an Add in the new color, and sends nothing for the same color', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(session);
        sent.length = 0;

        await bar.setColor(BossBarColor.Red);
        await bar.setColor(BossBarColor.Green);

        const events = bossEvents(sent);
        expect(events.map((event) => [event.eventType, event.color])).toEqual([
            [BossEventUpdateType.Remove, BossBarColor.Red],
            [BossEventUpdateType.Add, BossBarColor.Green]
        ]);
        expect(events[1]?.name).toBe('Ender Dragon');
    });

    it('sends UpdatePercent, clamped to 0..1, only to added players', async () => {
        const added = fakePlayer();
        const bystander = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(added.session);
        added.sent.length = 0;

        await bar.setPercent(2);
        await bar.setPercent(-3);

        const events = bossEvents(added.sent);
        expect(events.map((event) => event.eventType)).toEqual([
            BossEventUpdateType.UpdatePercent,
            BossEventUpdateType.UpdatePercent
        ]);
        expect(events.map((event) => event.healthPercent)).toEqual([1, 0]);
        // The flat layout carries every field on every event.
        expect(events[0]?.targetActorId).toBe(42n);
        expect(events[0]?.name).toBe('Ender Dragon');
        expect(events[0]?.color).toBe(BossBarColor.Red);
        expect(events[0]?.overlay).toBe(BossBarOverlay.Notched10);
        expect(bossEvents(bystander.sent)).toHaveLength(0);
    });

    it('sends UpdateName with the new title', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(session);
        sent.length = 0;

        await bar.setName('Dragon, enraged');

        const events = bossEvents(sent);
        expect(events).toHaveLength(1);
        expect(events[0]?.eventType).toBe(BossEventUpdateType.UpdateName);
        expect(events[0]?.name).toBe('Dragon, enraged');
        expect(events[0]?.targetActorId).toBe(42n);
    });

    it('hides the bar on removePlayer and stops updating that player', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(session);
        sent.length = 0;

        await bar.removePlayer(session);
        await bar.setPercent(0.25);

        const events = bossEvents(sent);
        expect(events).toHaveLength(1);
        expect(events[0]?.eventType).toBe(BossEventUpdateType.Remove);
        expect(events[0]?.targetActorId).toBe(42n);
        expect(bar.players()).toEqual([]);
    });

    it('drops a player who disconnects', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(session);
        sent.length = 0;

        await session.leave();
        await bar.setPercent(0.25);

        expect(bossEvents(sent)).toHaveLength(0);
        expect(bar.players()).toEqual([]);
    });

    it("forgets a player's bars when its session is torn down", async () => {
        // The player is still online here, so only the release can have dropped it: the
        // disconnect prune would have kept it.
        const { session, sent } = fakePlayer();
        const dragon = dragonBar();
        const wither = new BossBar({ actorUniqueId: 7n, name: 'Wither' });
        await dragon.addPlayer(session);
        await wither.addPlayer(session);
        sent.length = 0;

        session.disable();
        await BossBar.answerQuery(session, dragon.id);
        await BossBar.answerQuery(session, wither.id);

        expect(dragon.players()).toEqual([]);
        expect(wither.players()).toEqual([]);
        expect(bossEvents(sent)).toHaveLength(0);
    });

    it("answers a query only from the asking player's own bars", async () => {
        const watching = fakePlayer();
        const other = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(watching.session);
        watching.sent.length = 0;

        await BossBar.answerQuery(other.session, bar.id);
        await BossBar.answerQuery(watching.session, bar.id);

        expect(bossEvents(other.sent)).toHaveLength(0);
        expect(bossEvents(watching.sent).map((event) => event.eventType)).toEqual([BossEventUpdateType.Add]);
    });

    it('stops answering queries for a bar the player was removed from', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.addPlayer(session);
        await bar.removePlayer(session);
        sent.length = 0;

        await BossBar.answerQuery(session, bar.id);

        expect(bossEvents(sent)).toHaveLength(0);
    });

    it('moves the bar to a new actor with a Remove for the old id and an Add for the new', async () => {
        const { session, sent } = fakePlayer();
        const bar = dragonBar();
        await bar.setPercent(0.5);
        await bar.addPlayer(session);
        sent.length = 0;

        await bar.setActorUniqueId(99n);
        await bar.setPercent(0.25);

        const events = bossEvents(sent);
        expect(events.map((event) => [event.eventType, event.targetActorId])).toEqual([
            [BossEventUpdateType.Remove, 42n],
            [BossEventUpdateType.Add, 99n],
            [BossEventUpdateType.UpdatePercent, 99n]
        ]);
        expect(events[1]?.name).toBe('Ender Dragon');
        expect(events[1]?.healthPercent).toBe(0.5);
    });
});

describe('BossBar on a Java client', () => {
    /** A fake Java player and the `Boss Event`s its client is sent, read back off the wire, in send order. */
    const javaPlayer = () => {
        const events: JavaPayload<typeof BossEvent>[] = [];
        const { session, sent } = fakePlayer({
            java: <D extends JavaPacketDefinition>(definition: D, value: JavaPayload<D>) => {
                if (definition.key !== BossEvent.key) return;
                const frame = encodeJavaPacket(NEWEST_JAVA_RELEASE, definition, value);
                events.push(decodeJavaPacket(NEWEST_JAVA_RELEASE, BossEvent, readJavaPacketId(frame).body));
            }
        });
        return { session, sent, events };
    };

    it('shows, fills, renames and hides the bar under one UUID, and sends no Bedrock packet', async () => {
        const { session, sent, events } = javaPlayer();
        const bar = dragonBar();

        await bar.addPlayer(session);
        await bar.setPercent(0.25);
        await bar.setName('Wither');
        await bar.removePlayer(session);

        expect(bossEvents(sent)).toEqual([]);
        expect(events).toMatchObject([
            {
                operation: {
                    type: JavaBossEventOperation.Add,
                    title: 'Ender Dragon',
                    progress: 1,
                    color: JavaBossBarColor.Red,
                    overlay: JavaBossBarOverlay.Notched10,
                    flags: 0
                }
            },
            { operation: { type: JavaBossEventOperation.UpdateProgress, progress: 0.25 } },
            { operation: { type: JavaBossEventOperation.UpdateName, title: 'Wither' } },
            { operation: { type: JavaBossEventOperation.Remove } }
        ]);
        const uuids = new Set(events.map(({ uuid }) => uuid));
        expect(uuids.size).toBe(1);
    });

    it('gives two bars two UUIDs, so a client shows both', async () => {
        const { session, events } = javaPlayer();

        await dragonBar().addPlayer(session);
        await dragonBar().addPlayer(session);

        expect(new Set(events.map(({ uuid }) => uuid)).size).toBe(2);
    });
});
