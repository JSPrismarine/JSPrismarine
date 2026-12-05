import BossEventPacket, { BossEventUpdateType } from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import BossEventDecoder from './BossEventDecoder';

const event = (eventType: BossEventUpdateType, targetActorId = 42n): BossEventPacket =>
    Object.assign(new BossEventPacket(), { targetActorId, eventType });

describe('BossEventDecoder', () => {
    it('decodes a query into the bar bound to the actor it names', () => {
        const { view } = decodeView({ bossBars: new Map([[42n, 5]]) });

        expect(new BossEventDecoder().decode(event(BossEventUpdateType.Query), view)).toStrictEqual([
            { kind: 'queryBossBar', bar: 5 }
        ]);
    });

    it('drops a query about an actor with no bar on screen', () => {
        const { view, logged } = decodeView({ bossBars: new Map([[42n, 5]]) });

        expect(new BossEventDecoder().decode(event(BossEventUpdateType.Query, 43n), view)).toEqual([]);
        expect(logged).toHaveLength(1);
    });

    it('drops every other update type, which only the server sends', () => {
        const { view, logged } = decodeView();
        const decoder = new BossEventDecoder();

        expect(decoder.decode(event(BossEventUpdateType.Add), view)).toEqual([]);
        expect(decoder.decode(event(BossEventUpdateType.Remove), view)).toEqual([]);
        expect(logged).toEqual([]);
    });

    it('declares a read-lane intent only', () => {
        expect(new BossEventDecoder().intents).toEqual(['queryBossBar']);
    });
});
