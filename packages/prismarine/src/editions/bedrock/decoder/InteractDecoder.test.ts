import InteractPacket, { InteractAction } from '@jsprismarine/protocol/bedrock/packet/InteractPacket';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import InteractDecoder from './InteractDecoder';

const SELF = 7n;
const NPC = 20n;

const interact = (action: number, target: bigint): InteractPacket =>
    Object.assign(new InteractPacket(), { action, target });

describe('InteractDecoder', () => {
    it('decodes the inventory button naming the sender into an inventory open', () => {
        const { view, logged } = decodeView();

        expect(new InteractDecoder().decode(interact(InteractAction.OpenInventory, SELF), view)).toStrictEqual([
            { kind: 'openInventory' }
        ]);
        expect(logged).toEqual([]);
    });

    it("decodes a rider's inventory button, which names its mount, into the mount's screen", () => {
        const { view, logged } = decodeView({ tracked: [8n] });

        expect(new InteractDecoder().decode(interact(InteractAction.OpenInventory, 8n), view)).toStrictEqual([
            { kind: 'openMountInventory' }
        ]);
        expect(logged).toEqual([]);
    });

    it('drops an inventory open that names an actor the client has not been shown', () => {
        const { view, logged } = decodeView();

        expect(new InteractDecoder().decode(interact(InteractAction.OpenInventory, 8n), view)).toEqual([]);
        expect(logged).toEqual(['Dropped an inventory open from tester: actor 8 is not one they have been shown']);
    });

    it('ignores a mouse over without logging anything', () => {
        const { view, logged } = decodeView();

        expect(new InteractDecoder().decode(interact(InteractAction.InteractUpdate, 8n), view)).toEqual([]);
        expect(logged).toEqual([]);
    });

    it('decodes leaving a vehicle into a request to stop riding, whatever vehicle it names', () => {
        const { view } = decodeView();

        expect(new InteractDecoder().decode(interact(InteractAction.StopRiding, 8n), view)).toStrictEqual([
            { kind: 'stopRiding' }
        ]);
    });

    it('decodes an NPC open for an actor the client has been shown, leaving reach to the world', () => {
        const { view } = decodeView({ tracked: [NPC] });

        expect(new InteractDecoder().decode(interact(InteractAction.NpcOpen, NPC), view)).toStrictEqual([
            { kind: 'openNpc', target: NPC }
        ]);
    });

    it('drops an NPC open for an actor the client has not been shown', () => {
        const { view, logged } = decodeView();

        expect(new InteractDecoder().decode(interact(InteractAction.NpcOpen, NPC), view)).toEqual([]);
        expect(logged).toEqual([`Dropped an NPC open from tester: actor ${NPC} is not one they have been shown`]);
    });

    it('logs an action no client sends and decodes nothing', () => {
        const { view, logged } = decodeView();

        expect(new InteractDecoder().decode(interact(99, SELF), view)).toEqual([]);
        expect(logged).toEqual(['Dropped interact action 99 from tester: not one a client sends']);
    });

    it('declares the kinds it returns, so its handler runs in the input lane', () => {
        expect([...new InteractDecoder().intents].sort()).toEqual([
            'openInventory',
            'openMountInventory',
            'openNpc',
            'stopRiding'
        ]);
    });
});
