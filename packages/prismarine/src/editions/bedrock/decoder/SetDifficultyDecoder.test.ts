import { Difficulty } from '@jsprismarine/minecraft';
import SetDifficultyPacket from '@jsprismarine/protocol/bedrock/packet/SetDifficultyPacket';
import { describe, expect, it } from 'vitest';

import { decodeView } from '../../../testing/decodeView.test-utils';
import SetDifficultyDecoder from './SetDifficultyDecoder';

describe('SetDifficultyDecoder', () => {
    it('decodes the difficulty the client picked', () => {
        const { view } = decodeView();
        const packet = new SetDifficultyPacket({ difficulty: Difficulty.HARD });

        expect(new SetDifficultyDecoder().decode(packet, view)).toStrictEqual([
            { kind: 'setDifficulty', difficulty: Difficulty.HARD }
        ]);
    });
});
