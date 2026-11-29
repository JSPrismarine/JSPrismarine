import ServerboundLoadingScreenPacket, {
    ServerboundLoadingScreenPacketType
} from '@jsprismarine/protocol/bedrock/packet/ServerboundLoadingScreenPacket';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import ServerboundLoadingScreenDecoder from './ServerboundLoadingScreenDecoder';

const screen = (loadingScreenType: ServerboundLoadingScreenPacketType, loadingScreenId: number | null) =>
    new ServerboundLoadingScreenPacket({ loadingScreenType, loadingScreenId });

describe('ServerboundLoadingScreenDecoder', () => {
    it("decodes a world change's screen opening and closing by its id", () => {
        const { view, logged } = decodeView({ name: 'Steve' });
        const decoder = new ServerboundLoadingScreenDecoder();

        expect(decoder.decode(screen(ServerboundLoadingScreenPacketType.StartLoadingScreen, 3), view)).toEqual([
            { kind: 'openLoadingScreen', id: 3 }
        ]);
        expect(decoder.decode(screen(ServerboundLoadingScreenPacketType.EndLoadingScreen, 3), view)).toEqual([
            { kind: 'closeLoadingScreen', id: 3 }
        ]);
        expect(logged).toEqual([]);
    });

    it('logs the join screen, which carries no id, and decodes nothing', () => {
        const { view, logged } = decodeView({ name: 'Steve' });
        const decoder = new ServerboundLoadingScreenDecoder();

        expect(decoder.decode(screen(ServerboundLoadingScreenPacketType.StartLoadingScreen, null), view)).toEqual([]);
        expect(decoder.decode(screen(ServerboundLoadingScreenPacketType.EndLoadingScreen, null), view)).toEqual([]);
        expect(logged).toEqual(['Steve opened the join loading screen', 'Steve closed the join loading screen']);
    });
});
