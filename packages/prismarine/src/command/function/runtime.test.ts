/**
 * The function runtime over a real datapack.
 *
 * Written on disk and read through `@jsprismarine/packs` rather than built in
 * memory, because the thing worth testing is that the whole path holds: a
 * `.mcfunction` the loader routes, the tag merge, the compile, and the lines
 * reaching a dispatcher. The dispatcher itself is recorded here;
 * `commandStartup.test.ts` runs the same path against a booted server.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CommandSource } from '@jsprismarine/commands';
import { createCommandSource } from '@jsprismarine/commands';
import { testCommandHost } from '@jsprismarine/commands/testing';
import type { Diagnostic } from '@jsprismarine/mcfunction';
import { load } from '@jsprismarine/packs';
import { afterAll, describe, expect, it } from 'vitest';

import { buildContentTags } from '../../content/tags';
import type { FunctionContent } from './load';
import { loadServerFunctions } from './load';
import { FunctionRuntime } from './runtime';

const MCMETA = JSON.stringify({ pack: { description: 'functions', min_format: 121, max_format: 121 } });

const temporaryDirs: string[] = [];
afterAll(() => {
    for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

/** Writes a datapack folder and loads its function half through the real loader. */
const datapack = (files: Record<string, string>): FunctionContent => {
    const root = mkdtempSync(join(tmpdir(), 'jsp-functions-'));
    temporaryDirs.push(root);

    for (const [path, text] of Object.entries({ 'pack.mcmeta': MCMETA, ...files })) {
        const absolute = join(root, ...path.split('/'));
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, text);
    }

    const { definitions } = load([{ kind: 'datapack', path: root }]);
    return { functions: definitions.functions, tags: buildContentTags(definitions.tags) };
};

/** The runtime, plus the command lines its dispatcher was handed. */
const runtimeOver = (content: FunctionContent, forksPerLine = 1) => {
    const lines: string[] = [];
    const diagnostics: Diagnostic[] = [];
    const runtime = new FunctionRuntime({
        loaded: loadServerFunctions(content),
        dispatch: (commandLine) => {
            lines.push(commandLine);
            return { result: 1, forks: forksPerLine };
        },
        report: (diagnostic) => diagnostics.push(diagnostic)
    });
    return { runtime, lines, diagnostics };
};

/** A source over a host that answers nothing; the runtime only derives sources from it. */
const source = (): CommandSource => createCommandSource({ host: testCommandHost() });

describe('the function runtime over a datapack', () => {
    it('runs the lines of a function the loader routed', () => {
        const { runtime, lines } = runtimeOver(
            datapack({
                'data/fixture/function/greet.mcfunction': '# a comment\nsay hello\n\nsay again\n'
            })
        );

        expect(runtime.run('fixture:greet', source())).toEqual({ commands: 2, result: 2, matched: false });
        expect(lines).toEqual(['say hello', 'say again']);
    });

    it('substitutes a macro line from the compound the call carries', () => {
        const { runtime, lines } = runtimeOver(
            datapack({
                'data/fixture/function/place.mcfunction': '$setblock $(x) 70 $(z) minecraft:stone\n'
            })
        );

        expect(runtime.run('fixture:place', source(), '{x:4,z:-7}').commands).toBe(1);
        expect(lines).toEqual(['setblock 4 70 -7 minecraft:stone']);
    });

    it('substitutes a decimal from a compound `/function … with` printed, as Java prints it', () => {
        const { runtime, lines } = runtimeOver(
            datapack({ 'data/fixture/function/say.mcfunction': '$say $(n) $(name) $(at)\n' })
        );

        runtime.run('fixture:say', source(), '{at: {x: 1}, n: 1.0d, name: "Steve"}');
        expect(lines).toEqual(['say 1 Steve {x: 1}']);
    });

    it('dispatches a `function … with` line as a command, since the dispatcher has the world to read', () => {
        const { runtime, lines, diagnostics } = runtimeOver(
            datapack({
                'data/fixture/function/outer.mcfunction': 'function fixture:say with storage fixture:args\n',
                'data/fixture/function/say.mcfunction': '$say $(n)\n'
            })
        );

        runtime.run('fixture:outer', source());
        expect(lines).toEqual(['function fixture:say with storage fixture:args']);
        expect(diagnostics).toEqual([]);
    });

    it('skips a macro call whose compound is missing an entry, and says which', () => {
        const { runtime, lines, diagnostics } = runtimeOver(
            datapack({ 'data/fixture/function/place.mcfunction': '$say $(who)\n' })
        );

        expect(runtime.run('fixture:place', source(), '{other:1}').commands).toBe(0);
        expect(lines).toEqual([]);
        expect(diagnostics.map((entry) => entry.message)).toContainEqual(expect.stringContaining("no entry for 'who'"));
    });

    it('runs every member of a function tag, in order, once each', () => {
        const { runtime, lines } = runtimeOver(
            datapack({
                'data/fixture/function/first.mcfunction': 'say first\n',
                'data/fixture/function/second.mcfunction': 'say second\n',
                'data/fixture/tags/function/all.json': JSON.stringify({
                    values: ['fixture:first', 'fixture:second', 'fixture:first']
                })
            })
        );

        expect(runtime.run('#fixture:all', source()).commands).toBe(2);
        expect(lines).toEqual(['say first', 'say second']);
    });

    it('merges a tag across two packs, which is what lets both add to minecraft:tick', () => {
        const first = mkdtempSync(join(tmpdir(), 'jsp-functions-a-'));
        const second = mkdtempSync(join(tmpdir(), 'jsp-functions-b-'));
        temporaryDirs.push(first, second);

        const write = (root: string, files: Record<string, string>) => {
            for (const [path, text] of Object.entries({ 'pack.mcmeta': MCMETA, ...files })) {
                const absolute = join(root, ...path.split('/'));
                mkdirSync(dirname(absolute), { recursive: true });
                writeFileSync(absolute, text);
            }
        };
        write(first, {
            'data/a/function/one.mcfunction': 'say one\n',
            'data/minecraft/tags/function/tick.json': JSON.stringify({ values: ['a:one'] })
        });
        write(second, {
            'data/b/function/two.mcfunction': 'say two\n',
            'data/minecraft/tags/function/tick.json': JSON.stringify({ values: ['b:two'] })
        });

        const { definitions } = load([
            { kind: 'datapack', path: first },
            { kind: 'datapack', path: second }
        ]);
        const { runtime, lines } = runtimeOver({
            functions: definitions.functions,
            tags: buildContentTags(definitions.tags)
        });

        expect(runtime.tick(source())).toBe(2);
        expect(lines).toEqual(['say one', 'say two']);
    });

    it('leaves a file that does not compile out and reports it', () => {
        const { runtime, diagnostics } = runtimeOver(
            datapack({
                'data/fixture/function/bad.mcfunction': '/say a leading slash is not mcfunction\n',
                'data/fixture/function/good.mcfunction': 'say fine\n'
            })
        );

        expect(runtime.ids()).toEqual(['fixture:good']);
        expect(diagnostics.map((entry) => entry.code)).toContain('line.leading-slash');
    });

    it('reports a function nobody declared rather than failing silently', () => {
        const { runtime, diagnostics } = runtimeOver(datapack({}));

        expect(runtime.run('fixture:nothing', source())).toEqual({ commands: 0, result: 0, matched: false });
        expect(diagnostics.map((entry) => entry.message)).toContainEqual(
            expect.stringContaining('fixture:nothing does not exist')
        );
    });

    it('runs a schedule on the tick it comes due, once', () => {
        const { runtime, lines } = runtimeOver(datapack({ 'data/fixture/function/later.mcfunction': 'say later\n' }));

        expect(runtime.queue('fixture:later', 2, 'replace')).toBe(true);
        expect(runtime.tick(source())).toBe(0);
        expect(runtime.tick(source())).toBe(1);
        expect(runtime.tick(source())).toBe(0);
        expect(lines).toEqual(['say later']);
    });

    it('keeps one pending call per name under replace and several under append', () => {
        const { runtime } = runtimeOver(datapack({ 'data/fixture/function/later.mcfunction': 'say later\n' }));

        runtime.queue('fixture:later', 5, 'replace');
        runtime.queue('fixture:later', 9, 'replace');
        expect(runtime.queued).toBe(1);

        runtime.queue('fixture:later', 9, 'append');
        expect(runtime.queued).toBe(2);
        expect(runtime.clearQueue('fixture:later')).toBe(2);
        expect(runtime.queued).toBe(0);
    });

    it('stops a run that reaches the operation limit instead of looping forever', () => {
        const content = datapack({ 'data/fixture/function/loop.mcfunction': 'say round\nfunction fixture:loop\n' });
        const lines: string[] = [];
        const diagnostics: Diagnostic[] = [];
        const runtime = new FunctionRuntime({
            loaded: loadServerFunctions(content),
            dispatch: (commandLine) => {
                lines.push(commandLine);
                return { result: 1 };
            },
            report: (diagnostic) => diagnostics.push(diagnostic),
            limits: { maxCommandSequenceLength: 50 }
        });

        runtime.run('fixture:loop', source());

        expect(lines.length).toBeLessThan(50);
        expect(diagnostics.map((entry) => entry.code)).toContain('limit.command-sequence-length');
    });

    it('reports a /return the dispatcher routed back through requestReturn', () => {
        // The real path: `/return` reaches the runtime through the command
        // host, several frames below the dispatch running the line, so the
        // dispatcher here calls `requestReturn` the way the host does.
        const content = datapack({
            'data/fixture/function/early.mcfunction': 'say before\nreturn 5\nsay after\n'
        });
        const lines: string[] = [];
        const runtime: FunctionRuntime = new FunctionRuntime({
            loaded: loadServerFunctions(content),
            dispatch: (commandLine) => {
                lines.push(commandLine);
                if (commandLine === 'return 5') return { result: runtime.requestReturn(5) };
                return { result: 1 };
            },
            report: () => {}
        });

        expect(runtime.run('fixture:early', source())).toEqual({ commands: 2, result: 5, matched: true });
        expect(lines).toEqual(['say before', 'return 5']);
    });

    it('does not match a function that returned zero, or one that never returned', () => {
        const content = datapack({
            'data/fixture/function/zero.mcfunction': 'return 0\n',
            'data/fixture/function/plain.mcfunction': 'say nothing special\n'
        });
        const runtime: FunctionRuntime = new FunctionRuntime({
            loaded: loadServerFunctions(content),
            dispatch: (commandLine) =>
                commandLine === 'return 0' ? { result: runtime.requestReturn(0) } : { result: 1 },
            report: () => {}
        });

        expect(runtime.run('fixture:zero', source())).toEqual({ commands: 1, result: 0, matched: false });
        expect(runtime.run('fixture:plain', source()).matched).toBe(false);
    });

    it('refuses a /return with no function running', () => {
        const { runtime } = runtimeOver(datapack({}));

        expect(() => runtime.requestReturn(1)).toThrow('inside a function');
    });

    it('stops a run whose forks exceed the fork limit', () => {
        const content = datapack({ 'data/fixture/function/spread.mcfunction': 'execute as @e run say hi\n' });
        const { runtime, diagnostics } = (() => {
            const found: Diagnostic[] = [];
            return {
                runtime: new FunctionRuntime({
                    loaded: loadServerFunctions(content),
                    dispatch: () => ({ result: 1, forks: 20 }),
                    report: (diagnostic) => found.push(diagnostic),
                    limits: { maxCommandForks: 4 }
                }),
                diagnostics: found
            };
        })();

        runtime.run('fixture:spread', source());

        expect(diagnostics.map((entry) => entry.code)).toContain('limit.command-forks');
    });
});
