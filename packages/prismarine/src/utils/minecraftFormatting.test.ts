import { describe, expect, it } from 'vitest';

import { stripServerListCodes } from './minecraftFormatting';

describe('stripServerListCodes', () => {
    it('takes out both spellings of a code', () => {
        expect(stripServerListCodes('§dWelcome §L§7to &dmy &lserver')).toBe('Welcome to my server');
    });

    it('leaves an ampersand that starts no code', () => {
        expect(stripServerListCodes('Q&A, Salt & Pepper &')).toBe('Q&A, Salt & Pepper &');
    });
});
