import type { TextComponent } from '@jsprismarine/text/component';
import type { ShownTitle } from '../../../player/presenter/SessionPresenter';
import { TitleType } from '@jsprismarine/minecraft';
import type SetTitlePacket from '@jsprismarine/protocol/bedrock/packet/SetTitlePacket';
import { describe, expect, it } from 'vitest';
import { titlePacketOf } from './bedrockTitle';

const title = (kind: ShownTitle['kind'], text: TextComponent, raw?: boolean): ShownTitle =>
    ({ kind, text, ...(raw === undefined ? {} : { raw }) }) as ShownTitle;

describe('titlePacketOf', () => {
    it('sends a plain string title as a plain text type', () => {
        const packet = titlePacketOf(title('title', 'Hello world')) as SetTitlePacket;

        expect(packet.titleType).toBe(TitleType.TITLE);
        expect(packet.titleText).toBe('Hello world');
    });

    it('sends a plain literal component as a plain text type', () => {
        const packet = titlePacketOf(title('title', { text: 'Hello world' })) as SetTitlePacket;

        expect(packet.titleType).toBe(TitleType.TITLE);
        expect(packet.titleText).toBe('Hello world');
    });

    it('sends a translated component as a text object type with serialized rawtext', () => {
        const packet = titlePacketOf(
            title('title', {
                translate: 'multiplayer.player.joined',
                with: ['filfat']
            })
        ) as SetTitlePacket;

        expect(packet.titleType).toBe(TitleType.TITLE_TEXT_OBJECT);
        expect(JSON.parse(packet.titleText as string)).toEqual({
            rawtext: [{ translate: 'multiplayer.player.joined', with: { rawtext: [{ text: 'filfat' }] } }]
        });
    });

    it('sends a raw text object component as a text object type', () => {
        const packet = titlePacketOf(title('title', { text: 'raw json' }, true)) as SetTitlePacket;

        expect(packet.titleType).toBe(TitleType.TITLE_TEXT_OBJECT);
        expect(packet.titleText).toBe('{"rawtext":[{"text":"raw json"}]}');
    });

    it('handles subtitle and actionbar translated components', () => {
        const subtitle = titlePacketOf(
            title('subtitle', {
                translate: 'multiplayer.player.left',
                with: ['alex']
            })
        ) as SetTitlePacket;
        expect(subtitle.titleType).toBe(TitleType.SUBTITLE_TEXT_OBJECT);

        const actionbar = titlePacketOf(
            title('actionbar', {
                translate: 'multiplayer.player.joined',
                with: ['steve']
            })
        ) as SetTitlePacket;
        expect(actionbar.titleType).toBe(TitleType.ACTIONBAR_TEXT_OBJECT);
    });
});
