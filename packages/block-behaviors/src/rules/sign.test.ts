import { describe, expect, it } from 'vitest';

import { BLANK_SIGN, editSignText } from './sign';

describe('editSignText', () => {
    it("writes both faces, keeping each face's color and glow, and keeps Java's four lines of 384", () => {
        const sign = { ...BLANK_SIGN, front: { text: '', color: 'red', glowing: true } };
        const long = 'x'.repeat(400);

        const edited = editSignText(sign, `a\nb\nc\nd\ne`, long);

        expect(edited?.front).toEqual({ text: 'a\nb\nc\nd', color: 'red', glowing: true });
        expect(edited?.back.text).toHaveLength(384);
    });

    it('takes no edit on a waxed sign', () => {
        expect(editSignText({ ...BLANK_SIGN, waxed: true }, 'hi', '')).toBeUndefined();
    });
});
