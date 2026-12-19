import { assert, describe, expect, it } from 'vitest';
import StringReader from '../StringReader';
import { DefaultType } from '../arguments/ArgumentType';
import CommandSyntaxException from '../exceptions/CommandSyntaxException';

const { float } = DefaultType;

describe('floatumentTypeTest', () => {
    it('parse', () => {
        const reader = new StringReader('15');
        assert.equal(float().parse(reader), 15);
        assert.equal(reader.canRead(), false);
    });

    it('rounds parsed values to single precision', () => {
        const reader = new StringReader('1.23456789');

        expect(float().parse(reader)).toBe(1.2345678806304932);
    });

    it('refuses values that overflow single precision with default bounds', () => {
        expect(() => float().parse(new StringReader('1e39'))).toThrow(
            'Float must not be more than 3.4028235E38, found Infinity'
        );
    });

    it('formats float bounds and overflow as Java does', () => {
        const reader = new StringReader('1e39');
        const floatMax = float().getMaximum();

        expect(() => float(-floatMax, floatMax).parse(reader)).toThrow(
            'Float must not be more than 3.4028235E38, found Infinity'
        );
    });

    it('prints the smallest float with Java decimal selection', () => {
        expect(() => float(1e-45).parse(new StringReader('0'))).toThrow(
            'Float must not be less than 1.4E-45, found 0.0'
        );
    });

    it('chooses the even decimal when two shortest float strings are equally close', () => {
        expect(() => float(0.000244140625).parse(new StringReader('0'))).toThrow(
            'Float must not be less than 2.4414062E-4, found 0.0'
        );
    });

    it('parse_tooSmall', async () => {
        const reader = new StringReader('-5');
        try {
            float(0, 100).parse(reader);
        } catch (ex: any) {
            expect(ex.getType().toString()).to.equal(
                CommandSyntaxException.BUILT_IN_EXCEPTIONS.floatTooLow().toString()
            );
            assert.equal(ex.getCursor(), 0);
            return;
        }
        assert.fail();
    });

    it('parse_tooBig', async () => {
        const reader = new StringReader('5');
        try {
            float(-100, 0).parse(reader);
        } catch (ex: any) {
            expect(ex.getType().toString()).to.equal(
                CommandSyntaxException.BUILT_IN_EXCEPTIONS.floatTooHigh().toString()
            );
            assert.equal(ex.getCursor(), 0);
            return;
        }
        assert.fail();
    });

    it('parse_tooBig_reportsFloat', async () => {
        const reader = new StringReader('5');
        try {
            float(-100, 0).parse(reader);
        } catch (ex: any) {
            expect(ex.getMessage()).to.contain('Float must not be more than 0.0, found 5.0');
            return;
        }
        assert.fail();
    });

    it('parse_tooSmall_reportsFloat', async () => {
        const reader = new StringReader('-5');
        try {
            float(0, 100).parse(reader);
        } catch (ex: any) {
            expect(ex.getMessage()).to.contain('Float must not be less than 0.0, found -5.0');
            return;
        }
        assert.fail();
    });
});
