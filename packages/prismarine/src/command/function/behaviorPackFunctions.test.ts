import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CommandSource } from '@jsprismarine/commands';
import { createCommandSource } from '@jsprismarine/commands';
import { testCommandHost } from '@jsprismarine/commands/testing';
import type { Definition } from '@jsprismarine/packs';
import { afterAll, describe, expect, it } from 'vitest';

import { readBehaviorPackFunctions, withBehaviorPackFunctions } from './behaviorPackFunctions';
import { loadServerFunctions } from './load';
import { FunctionRuntime } from './runtime';

const temporaryDirs: string[] = [];
afterAll(() => {
    for (const dir of temporaryDirs) rmSync(dir, { recursive: true, force: true });
});

/** Writes a behavior pack folder holding the given files. */
const behaviorPack = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), 'jsp-bp-functions-'));
    temporaryDirs.push(root);
    write(root, files);
    return root;
};

const write = (root: string, files: Record<string, string>): void => {
    for (const [path, text] of Object.entries(files)) {
        const absolute = join(root, ...path.split('/'));
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, text);
    }
};

/**
 * The runtime over the packs' functions and any datapack functions given, plus the command lines
 * its dispatcher was handed and the dialect each was handed in.
 */
const runtimeOver = (directories: readonly string[], datapack: ReadonlyMap<string, Definition> = new Map()) => {
    const lines: string[] = [];
    const dialects: string[] = [];
    const runtime = new FunctionRuntime({
        loaded: loadServerFunctions(
            withBehaviorPackFunctions({ functions: datapack }, readBehaviorPackFunctions(directories))
        ),
        dispatch: (commandLine, source) => {
            lines.push(commandLine);
            dialects.push(source.dialect);
            return { result: 1, forks: 1 };
        },
        report: () => {}
    });
    return { runtime, lines, dialects };
};

/** A datapack function, as the pack loader files one. */
const datapackFunction = (identifier: string, data: string): [string, Definition] => [
    identifier,
    { identifier, registry: 'functions', pack: 'datapack', path: `${identifier}.mcfunction`, data }
];

/** The source a tick or `/function` starts a function with, in Java's dialect. */
const source = (): CommandSource => createCommandSource({ host: testCommandHost(), dialect: 'java' });

describe('behavior pack functions', () => {
    it('runs a function by its path under functions/', () => {
        const pack = behaviorPack({ 'functions/init/ouch.mcfunction': 'say ouch\n' });
        const { runtime, lines } = runtimeOver([pack]);

        expect(runtime.run('minecraft:init/ouch', source()).commands).toBe(1);
        expect(lines).toEqual(['say ouch']);
    });

    it('runs a behavior pack function’s lines as Bedrock commands, whoever called it', () => {
        const pack = behaviorPack({ 'functions/init/ouch.mcfunction': 'say ouch\n' });
        const { runtime, lines, dialects } = runtimeOver(
            [pack],
            new Map([datapackFunction('fixture:outer', 'say before\nfunction minecraft:init/ouch\nsay after\n')])
        );

        runtime.run('fixture:outer', source());

        expect(lines).toEqual(['say before', 'say ouch', 'say after']);
        expect(dialects).toEqual(['java', 'bedrock', 'java']);
    });

    it('runs what an edited file says once the files are read again, as /reload does', () => {
        const pack = behaviorPack({ 'functions/greet.mcfunction': 'say before\n' });
        expect(runtimeOver([pack]).runtime.run('minecraft:greet', source()).commands).toBe(1);

        write(pack, { 'functions/greet.mcfunction': 'say after\nsay again\n' });
        const { runtime, lines } = runtimeOver([pack]);

        expect(runtime.run('minecraft:greet', source()).commands).toBe(2);
        expect(lines).toEqual(['say after', 'say again']);
    });

    it('runs the functions every pack’s tick.json lists each tick', () => {
        const first = behaviorPack({
            'functions/one.mcfunction': 'say one\n',
            'functions/tick.json': JSON.stringify({ values: ['one'] })
        });
        const second = behaviorPack({
            'functions/two.mcfunction': 'say two\n',
            'functions/tick.json': JSON.stringify({ values: ['two'] })
        });
        const { runtime, lines } = runtimeOver([first, second]);

        expect(runtime.tick(source())).toBe(2);
        expect(lines).toEqual(['say one', 'say two']);
    });

    it('lets a later pack replace an earlier pack’s function', () => {
        const first = behaviorPack({ 'functions/greet.mcfunction': 'say first\n' });
        const second = behaviorPack({ 'functions/greet.mcfunction': 'say second\n' });
        const { runtime, lines } = runtimeOver([first, second]);

        runtime.run('minecraft:greet', source());

        expect(lines).toEqual(['say second']);
    });

    it('reports a tick.json without a values list and reads the rest', () => {
        const pack = behaviorPack({
            'functions/greet.mcfunction': 'say hi\n',
            'functions/tick.json': '{}'
        });
        const read = readBehaviorPackFunctions([pack]);

        expect(read.tick).toEqual([]);
        expect(read.problems).toHaveLength(1);
        expect([...read.functions.keys()]).toEqual(['minecraft:greet']);
    });
});
