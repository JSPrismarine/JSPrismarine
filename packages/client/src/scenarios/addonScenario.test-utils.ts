/**
 * What the scenarios of JSPrismarine's own addons share: an addon compiled from its sources as a
 * pack a server loads, and a command's answer.
 */
import { execFile } from 'node:child_process';
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect } from 'vitest';

import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { shownCount, shownText, wasShown } from './scenarioSupport.test-utils';

/** The repository's `addons/` folder. */
const ADDONS_ROOT = fileURLToPath(new URL('../../../../addons/', import.meta.url));

/** What a copy of an addon leaves out: the project that builds its scripts, and any scripts a build left there. */
const SKIPPED = ['package.json', 'tsconfig.json', 'turbo.json', 'src', 'node_modules', 'scripts'];

/**
 * Copies an addon into `into` and compiles its scripts there with the `tsc-ts` it builds with, as
 * `@jsprismarine/addon-tools`' `compileAddon` does, so a stale or missing `scripts/` in the
 * checkout cannot stand in for the sources.
 * @returns The copy's folder.
 */
export const compiledAddon = async (name: string, into: string): Promise<string> => {
    const source = path.join(ADDONS_ROOT, name);
    const target = path.join(into, name);
    cpSync(source, target, {
        recursive: true,
        filter: (file) => !SKIPPED.some((entry) => file === path.join(source, entry))
    });
    const tscTs = path.join(
        path.dirname(createRequire(path.join(source, 'package.json')).resolve('tsc-ts/package.json')),
        'bin',
        'tsc-ts.js'
    );
    await promisify(execFile)(
        process.execPath,
        [
            tscTs,
            '-p',
            path.join(source, 'tsconfig.json'),
            '--pretty',
            'false',
            '--outDir',
            path.join(target, 'scripts')
        ],
        { cwd: source, env: { ...process.env, TSC_TS_CACHE: '0' } }
    );
    return target;
};

/** Runs a player's command and ticks until the player is shown a line matching `expected`. */
export const answersOf = async (
    server: LoopbackServer,
    player: LoopbackPlayer,
    line: string,
    expected: string | RegExp
): Promise<void> => {
    const from = shownCount(player);
    await player.runCommand(line);
    try {
        await server.until(() => wasShown(player, expected, from), `${line} never answered ${String(expected)}`);
    } catch (error) {
        // The lines it did answer with say more than the timeout does.
        expect(JSON.stringify(shownText(player, from)), `${line} never answered ${String(expected)}`).toMatch(expected);
        throw error;
    }
};
