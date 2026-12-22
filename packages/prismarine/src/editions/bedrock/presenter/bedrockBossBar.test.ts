import { BossEventUpdateType } from '@jsprismarine/protocol/bedrock/packet/BossEventPacket';
import { describe, expect, it } from 'vitest';
import { bossEventOf } from './bedrockBossBar';

const bar = (title: Parameters<typeof bossEventOf>[1]['title']): Parameters<typeof bossEventOf>[1] => ({
    id: 1,
    title,
    progress: 0.5,
    color: 'pink' as const,
    style: 'progress' as const
});

describe('bossEventOf', () => {
    it('renders a translated title with its arguments resolved', () => {
        const packet = bossEventOf(
            'add',
            bar({
                translate: 'multiplayer.player.joined',
                with: ['filfat']
            }),
            42n
        );

        expect(packet.name).toBe('filfat joined the game');
        expect(packet.eventType).toBe(BossEventUpdateType.Add);
        expect(packet.targetActorId).toBe(42n);
    });

    it('renders an unknown key with its fallback and arguments', () => {
        const packet = bossEventOf(
            'add',
            bar({
                translate: 'addon.notice',
                fallback: 'Saved %s',
                with: ['world']
            }),
            1n
        );

        expect(packet.name).toBe('Saved world');
    });

    it('renders a string title unchanged', () => {
        const packet = bossEventOf('add', bar('TPS'), 7n);

        expect(packet.name).toBe('TPS');
        expect(packet.eventType).toBe(BossEventUpdateType.Add);
        expect(packet.targetActorId).toBe(7n);
    });

    it('shows the key for a translation with no template or fallback', () => {
        const packet = bossEventOf(
            'add',
            bar({
                translate: 'addon.missing.key',
                with: ['a', 'b']
            }),
            0n
        );

        expect(packet.name).toBe('addon.missing.key [a, b]');
    });
});
