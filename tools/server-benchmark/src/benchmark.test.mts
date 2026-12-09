import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { ProtocolVersions, newestRelease } from '@jsprismarine/protocol';
import { beforeAll, describe, expect, it } from 'vitest';

import { busyCoresBetween, fallbackReason, roundOrder, runOnce, stepTarget } from './benchmark.mts';
import { PLAY_BEHAVIORS } from './fleet.mts';
import { generationDelta } from './results.mts';
import {
    SERVERS,
    bdsPin,
    buildJspExecutable,
    parseGenerationCounts,
    protocolWindowFor,
    useJspExecutable
} from './servers.mts';

import type { RunResult } from './results.mts';

describe('roundOrder', () => {
    it('puts every server in every position once over as many rounds as there are servers', () => {
        const servers = ['jsprismarine-nethernet', 'pumpkin', 'bds'] as const;
        const orders = [0, 1, 2].map((round) => roundOrder(servers, round));
        expect(orders).toEqual([
            ['jsprismarine-nethernet', 'pumpkin', 'bds'],
            ['pumpkin', 'bds', 'jsprismarine-nethernet'],
            ['bds', 'jsprismarine-nethernet', 'pumpkin']
        ]);
        for (const position of [0, 1, 2]) {
            expect(new Set(orders.map((order) => order[position]))).toEqual(new Set(servers));
        }
    });
});

describe('generation counts', () => {
    const report = parseGenerationCounts('{"tasks":{"terrain":12,"features":7},"withoutNativeKernel":0}');

    it('reads what /debug generation prints and refuses anything else', () => {
        expect(report).toEqual({ tasks: { terrain: 12, features: 7 }, withoutNativeKernel: 0 });
        expect(() => parseGenerationCounts('{"tasks":{"terrain":"12"},"withoutNativeKernel":0}')).toThrow();
        expect(() => parseGenerationCounts('{"tasks":{}}')).toThrow();
    });

    it('gives a phase the tasks it added, leaving out the statuses it ran none of', () => {
        const later = { tasks: { terrain: 20, features: 7, full: 3 }, withoutNativeKernel: 2 };
        expect(generationDelta(report, later)).toEqual({ tasks: { terrain: 8, full: 3 }, withoutNativeKernel: 2 });
    });

    it('fails a run whose generation fell back to TypeScript in any phase', () => {
        const phase = (withoutNativeKernel: number) => ({
            wallMs: 1,
            cpuMs: 1,
            columns: 0,
            columnPackets: 0,
            sections: 0,
            bytesReceived: 0,
            stepsTimedOut: 0,
            generation: { tasks: { terrain: 4 }, withoutNativeKernel }
        });
        expect(fallbackReason(null)).toBeUndefined();
        expect(fallbackReason({ join: phase(0), travel: phase(0), idle: phase(0) })).toBeUndefined();
        expect(fallbackReason({ join: phase(0), travel: phase(3), idle: phase(0), play: phase(1) })).toMatch(
            /^4 generation tasks ran without the native worldgen library/
        );
    });
});

describe('busyCoresBetween', () => {
    it("sums each CPU's busy share, so a core's worth of work reads 1 however it is spread", () => {
        const before = [
            { busy: 0, total: 0 },
            { busy: 0, total: 0 }
        ];

        expect(
            busyCoresBetween(before, [
                { busy: 1_000, total: 1_000 },
                { busy: 0, total: 1_000 }
            ])
        ).toBe(1);
        expect(
            busyCoresBetween(before, [
                { busy: 500, total: 1_000 },
                { busy: 500, total: 1_000 }
            ])
        ).toBe(1);
        expect(
            busyCoresBetween(before, [
                { busy: 100, total: 1_000 },
                { busy: 0, total: 1_000 }
            ])
        ).toBe(0.1);
    });
});

describe('protocolWindowFor', () => {
    it('keeps the default window for the newest release and widens it to reach an older one', () => {
        expect(protocolWindowFor(newestRelease.protocolVersion)).toBe(1);
        expect(protocolWindowFor(ProtocolVersions.v2193.protocolVersion)).toBeGreaterThan(1);
        expect(protocolWindowFor(ProtocolVersions.v2193.protocolVersion)).toBe(
            protocolWindowFor(ProtocolVersions.v2225.protocolVersion) + 1
        );
    });
});

describe('stepTarget', () => {
    it('moves each bot the same distance per step along its own heading', () => {
        const targets = [0, 1, 2, 3].map((index) => stepTarget(index, 4, 2, 64));
        expect(targets).toEqual([
            { x: 128, z: 0 },
            { x: 0, z: 128 },
            { x: -128, z: 0 },
            { x: 0, z: -128 }
        ]);
    });
});

// Compiles the Bun AOT executable, starts it and joins a bot. It measures nothing
// the assertions depend on, but its run time depends on the machine, so CI leaves it out.
describe('runOnce against JSPrismarine', { tags: ['performance'] }, () => {
    let result: RunResult;

    beforeAll(async () => {
        const workDir = mkdtempSync(path.join(tmpdir(), 'jsp-server-benchmark-test-'));
        try {
            useJspExecutable(buildJspExecutable(path.join(workDir, 'stage'), () => {}));
            result = await runOnce({
                server: SERVERS['jsprismarine-raknet'],
                scenario: {
                    id: 'flat',
                    worlds: { 'jsprismarine-raknet': SERVERS['jsprismarine-raknet'].world('flat') },
                    bots: 1,
                    viewDistance: 4,
                    simulationDistance: 10,
                    steps: 1,
                    stepBlocks: 64,
                    teleportY: -60,
                    idleMs: 1_000,
                    playMs: 3_000,
                    playBehaviors: PLAY_BEHAVIORS,
                    stepTimeoutMs: 60_000
                },
                round: 0,
                position: 0,
                workDir,
                seed: 1,
                port: 19_472,
                readyTimeoutMs: 240_000,
                loginTimeoutMs: 60_000,
                protocolVersion: bdsPin().protocol,
                stopTimeoutMs: 60_000,
                quietBusyLimit: Number.POSITIVE_INFINITY,
                cooldownMs: 60_000,
                log: () => {}
            });
        } finally {
            rmSync(workDir, { recursive: true, force: true });
        }
    }, 600_000);

    it('finishes every phase with the bot joined', () => {
        expect(result.error).toBeUndefined();
        expect(result.bots.joined).toBe(1);
        expect(result.bots.disconnects).toEqual([]);
    });

    it('counts the columns and bytes the bot received while it traveled', () => {
        expect(result.phases?.travel.columns).toBeGreaterThan(0);
        expect(result.phases?.travel.bytesReceived).toBeGreaterThan(0);
    });

    it('has the bot walk, look around and break blocks in the play phase alone', () => {
        expect(result.phases?.play?.actions).toEqual({
            move: expect.any(Number),
            look: expect.any(Number),
            break: expect.any(Number)
        });
        expect(result.phases?.idle.actions).toEqual({});
    });

    it('reads the generation tasks at every phase boundary, none of them on the fallback', () => {
        expect(result.phases?.travel.generation?.withoutNativeKernel).toBe(0);
        expect(result.phases?.play?.generation).toEqual(expect.objectContaining({ withoutNativeKernel: 0 }));
    });

    it('samples the memory of the server process', () => {
        expect(result.peakRssBytes).toBeGreaterThan(0);
    });
});
