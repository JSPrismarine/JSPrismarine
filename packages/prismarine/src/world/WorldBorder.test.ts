import { describe, expect, it } from 'vitest';

import type { WorldBorderChange } from './WorldBorder';
import { DEFAULT_WORLD_BORDER, WorldBorder, worldBorderSettingsOf } from './WorldBorder';

/** A border that records the changes its clients would be shown. */
const recorded = (settings = DEFAULT_WORLD_BORDER) => {
    const changes: WorldBorderChange[] = [];
    const border = new WorldBorder(settings, (change) => changes.push(change));
    return { border, changes };
};

describe('WorldBorder', () => {
    it("starts as Java's default border", () => {
        const border = new WorldBorder();
        expect(border.getSize()).toBe(59_999_968);
        expect(border.getMinX()).toBe(-29_999_984);
        expect(border.getMaxZ()).toBe(29_999_984);
        expect(border.getWarningTime()).toBe(300);
        expect(border.getLerpTime()).toBe(0);
    });

    it('moves from one size to another one tick at a time, then stands still', () => {
        const { border, changes } = recorded();
        border.lerpSizeBetween(100, 50, 10);
        expect(changes).toEqual([{ kind: 'lerpSize', from: 100, to: 50, ticks: 10 }]);
        expect(border.getSize()).toBe(100);
        expect(border.getLerpTarget()).toBe(50);

        for (let tick = 0; tick < 4; tick++) border.tick();
        expect(border.getSize()).toBe(80);
        expect(border.getLerpTime()).toBe(6);
        // The server's bounds read the size before this tick's step.
        expect(border.getMaxX()).toBe(42.5);

        for (let tick = 0; tick < 6; tick++) border.tick();
        expect(border.getSize()).toBe(50);
        expect(border.getLerpTime()).toBe(0);
        expect(border.getMaxX()).toBe(25);
    });

    it('treats a change to the size it already has as standing still', () => {
        const border = new WorldBorder();
        border.lerpSizeBetween(10, 10, 100);
        expect(border.getLerpTime()).toBe(0);
        expect(border.getSize()).toBe(10);
    });

    it('carries a saved change on from where it was', () => {
        const border = new WorldBorder({ ...DEFAULT_WORLD_BORDER, size: 80, lerpTarget: 40, lerpTime: 20 });
        expect(border.settings()).toMatchObject({ size: 80, lerpTarget: 40, lerpTime: 20 });
        border.tick();
        expect(border.getSize()).toBe(78);
    });

    it('holds the far edges outside, as a block column on the edge is', () => {
        const border = new WorldBorder();
        border.setSize(16);
        expect(border.isWithinBounds(-8, -8)).toBe(true);
        expect(border.isWithinBounds(7.99, 0)).toBe(true);
        expect(border.isWithinBounds(8, 0)).toBe(false);
        expect(border.isBoxWithinBounds({ minX: 7.4, minZ: 0, maxX: 8, maxZ: 0.6 })).toBe(true);
        expect(border.isBoxWithinBounds({ minX: 7.5, minZ: 0, maxX: 8.1, maxZ: 0.6 })).toBe(false);
    });

    it('holds a point to the block inside the border nearest it, as a portal target is held', () => {
        const border = new WorldBorder();
        border.setCenter(0.5, 0.5);
        border.setSize(16);
        expect(border.clampToBounds(100.7, 64.2, -50)).toEqual({ x: 8, y: 64, z: -8 });
        expect(border.clampToBounds(3.5, 70, 2)).toEqual({ x: 3, y: 70, z: 2 });
    });

    it('hurts past the buffer, a point for each block times the damage, at least 1', () => {
        const border = new WorldBorder();
        border.setCenter(0, 0);
        border.setSize(10);
        const at = (x: number) => border.damageAt({ minX: x - 0.3, minZ: -0.3, maxX: x + 0.3, maxZ: 0.3 }, x, 0);
        expect(at(0)).toBe(0);
        // Out by 4 blocks is still within the 5 block buffer.
        expect(at(9)).toBe(0);
        // Out by 6 is a block past it: 0.2 floors to 0, raised to 1.
        expect(at(11)).toBe(1);
        // Out by 25 is 20 blocks past: 4.
        expect(at(30)).toBe(4);
        border.setDamagePerBlock(0);
        expect(at(30)).toBe(0);
    });

    it('tells its clients each change they draw, and keeps the damage to itself', () => {
        const { border, changes } = recorded();
        border.setCenter(4, -2);
        border.setSize(64);
        border.setWarningTime(200);
        border.setWarningBlocks(8);
        border.setDamagePerBlock(1);
        border.setSafeZone(2);
        expect(changes).toEqual([
            { kind: 'center', x: 4, z: -2 },
            { kind: 'size', size: 64 },
            { kind: 'warningTime', ticks: 200 },
            { kind: 'warningBlocks', blocks: 8 }
        ]);
        expect(border.shown()).toEqual({
            centerX: 4,
            centerZ: -2,
            size: 64,
            lerpTarget: 64,
            lerpTime: 0,
            absoluteMaxSize: 29_999_984,
            warningBlocks: 8,
            warningTime: 200
        });
    });

    it('reads a saved border back, and refuses a center out of range', () => {
        const border = new WorldBorder();
        border.setCenter(100, 200);
        border.lerpSizeBetween(300, 30, 40);
        const saved = JSON.parse(JSON.stringify(border.settings()));
        expect(worldBorderSettingsOf(saved)).toEqual(border.settings());
        expect(worldBorderSettingsOf({ ...saved, centerX: 30_000_000 })).toBeUndefined();
        expect(worldBorderSettingsOf({ ...saved, size: 'wide' })).toBeUndefined();
        // A Java client is sent these as integers, which a fraction or a negative count cannot be.
        expect(worldBorderSettingsOf({ ...saved, lerpTime: 400.5 })).toBeUndefined();
        expect(worldBorderSettingsOf({ ...saved, lerpTime: -1 })).toBeUndefined();
        expect(worldBorderSettingsOf({ ...saved, warningTime: 1.5 })).toBeUndefined();
        expect(worldBorderSettingsOf({ ...saved, warningBlocks: 2.5 })).toBeUndefined();
    });
});
