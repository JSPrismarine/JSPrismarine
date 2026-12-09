import { describe, expect, it } from 'vitest';

import { readCommandTreeLine } from './commandTreeLine.ts';

describe('readCommandTreeLine', () => {
    it("reads both editions' counts off the line the server logs, color codes and all", () => {
        expect(
            readCommandTreeLine(
                'Registered §b81§r Java and §b79§r Bedrock command(s) in §e12 ms§r; §e3§r vanilla command(s) need a subsystem this server does not have'
            )
        ).toEqual({ java: 81, bedrock: 79 });
    });

    it('reads nothing from the one-tree line the server wrote before it built one per edition', () => {
        expect(readCommandTreeLine('Registered §b81§r command(s) in §e12 ms§r')).toBeUndefined();
    });
});
