import { describe, expect, it } from 'vitest';

import type { ExchangeCapture, ExchangedPacket, ExchangeScenario } from './exchange';
import { exchangeDifferences, recordingDifferences } from './exchange';

const packet = (name: string, fields: Record<string, unknown> = {}): ExchangedPacket => ({ name, fields });

describe('exchangeDifferences', () => {
    it('finds none in the same packets with the same fields', () => {
        const sent = [packet('ContainerOpenPacket', { windowId: 2 }), packet('InventoryContentPacket')];

        expect(exchangeDifferences(sent, sent)).toEqual([]);
    });

    it('names an extra packet once and still compares the packets after it', () => {
        const capture = [packet('ChangeDimensionPacket'), packet('SetHealthPacket', { health: 20 })];
        const replay = [
            packet('ChangeDimensionPacket'),
            packet('PlayStatusPacket'),
            packet('SetHealthPacket', { health: 10 })
        ];

        expect(exchangeDifferences(capture, replay)).toEqual([
            'packet 2 is an extra PlayStatusPacket',
            "SetHealthPacket's health is 10 where BDS sends 20"
        ]);
    });

    it('reports a missing packet after a field difference, so neither hides the other', () => {
        const capture = [
            packet('InventoryContentPacket', { containerId: 0 }),
            packet('ContainerOpenPacket', { windowId: 2 })
        ];
        const replay = [packet('InventoryContentPacket', { containerId: 7 })];

        expect(exchangeDifferences(capture, replay)).toEqual([
            "InventoryContentPacket's containerId is 7 where BDS sends 0",
            "BDS's packet 2, ContainerOpenPacket, is never sent"
        ]);
    });
});

describe('recordingDifferences', () => {
    const scenario = (watched: boolean): ExchangeScenario => ({
        id: 'row-boat-watched',
        description: 'A player rows while another watches.',
        subjects: {},
        settleTicks: 0,
        run: async () => {},
        ...(watched ? { watcher: { subjects: { SetActorLinkPacket: ['link.type'] } } } : {})
    });
    const capture = (watched?: ExchangedPacket[]): ExchangeCapture => ({
        scenario: 'row-boat-watched',
        protocolVersion: 2225,
        server: '1.26.60.6',
        packets: [],
        ...(watched === undefined ? {} : { watched })
    });

    it("names the watcher's differences apart from the player's", () => {
        const unlinked = [packet('SetActorLinkPacket', { 'link.type': 0 })];

        expect(recordingDifferences(scenario(true), capture(unlinked), { packets: [], watched: [] })).toEqual([
            "the watcher: BDS's packet 1, SetActorLinkPacket, is never sent"
        ]);
        expect(recordingDifferences(scenario(true), capture(unlinked), { packets: [], watched: unlinked })).toEqual([]);
    });

    it('asks for a capture when a scenario with a watcher has none of its packets', () => {
        expect(recordingDifferences(scenario(true), capture(), { packets: [], watched: [] })).toEqual([
            'the capture has no watcher; run dump:bedrock --pass exchanges'
        ]);
    });

    it('compares only the player for a scenario without a watcher', () => {
        expect(recordingDifferences(scenario(false), capture(), { packets: [] })).toEqual([]);
    });
});
