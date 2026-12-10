import { describe, expect, it } from 'vitest';

import { CameraAimAssistAction } from '@jsprismarine/protocol/bedrock/packet/CameraAimAssistPacket';
import type CameraAimAssistPacket from '@jsprismarine/protocol/bedrock/packet/CameraAimAssistPacket';
import {
    aimAssistAllowed,
    aimAssistPresetNamed,
    aimAssistSettingsOf,
    DEFAULT_AIM_ASSIST,
    registerAimAssistPresets,
    reportAimAssist,
    setAimAssist
} from './aimAssist';
import type { AimAssistSettings } from './aimAssist';

const settings: AimAssistSettings = {
    presetId: 'minecraft:aim_assist_default',
    viewAngle: { x: 21, y: 22 },
    distance: 3,
    targetMode: 'distance'
};

/** The fields of a packet a test compares. */
const fieldsOf = (packet: CameraAimAssistPacket | undefined) => {
    const data = packet?.getPacketData();
    if (data === null || data === undefined) return undefined;
    return {
        presetId: data.presetId,
        x: data.viewAngle.x,
        y: data.viewAngle.y,
        distance: data.distance,
        targetMode: data.targetMode,
        action: data.action
    };
};

const SET = {
    presetId: settings.presetId,
    x: 21,
    y: 22,
    distance: 3,
    targetMode: 1,
    action: CameraAimAssistAction.SET
};
const CLEAR = { presetId: '', x: 30, y: 45, distance: 5.7, targetMode: 0, action: CameraAimAssistAction.CLEAR };

describe('a player’s aim assist', () => {
    it('starts disallowed and without settings', () => {
        const player = {};

        expect(aimAssistAllowed(player)).toBe(false);
        expect(aimAssistSettingsOf(player)).toBeUndefined();
    });

    it('keeps the settings it is given and sends them', () => {
        const player = {};

        expect(fieldsOf(setAimAssist(player, settings))).toEqual(SET);
        expect(aimAssistSettingsOf(player)).toEqual(settings);
    });

    it('forgets its settings on a clear and sends the clear', () => {
        const player = {};
        setAimAssist(player, settings);

        expect(fieldsOf(setAimAssist(player, undefined))).toEqual(CLEAR);
        expect(aimAssistSettingsOf(player)).toBeUndefined();
    });

    it('takes the flag of each report, whatever its action', () => {
        const player = {};

        reportAimAssist(player, { clear: false, allowed: true });
        expect(aimAssistAllowed(player)).toBe(true);
        reportAimAssist(player, { clear: true, allowed: false });
        expect(aimAssistAllowed(player)).toBe(false);
    });

    it('does not answer a report that sets from a camera preset', () => {
        const player = {};
        setAimAssist(player, settings);

        expect(reportAimAssist(player, { clear: false, allowed: true })).toBeUndefined();
        expect(reportAimAssist(player, { clear: false, allowed: false })).toBeUndefined();
    });

    it('answers a clear report with the settings when the client allows aim assist', () => {
        const player = {};
        setAimAssist(player, settings);

        expect(fieldsOf(reportAimAssist(player, { clear: true, allowed: true }))).toEqual(SET);
    });

    it('answers a clear report with a clear when the client disallows aim assist, and keeps the settings', () => {
        const player = {};
        setAimAssist(player, settings);

        expect(fieldsOf(reportAimAssist(player, { clear: true, allowed: false }))).toEqual(CLEAR);
        expect(fieldsOf(reportAimAssist(player, { clear: true, allowed: true }))).toEqual(SET);
    });

    it('answers a clear report with a clear when the player has no settings', () => {
        expect(fieldsOf(reportAimAssist({}, { clear: true, allowed: true }))).toEqual(CLEAR);
    });
});

describe('the presets a command can name', () => {
    it('finds the vanilla preset with or without its namespace', () => {
        const level = {};

        expect(aimAssistPresetNamed(level, 'aim_assist_default')).toBe(DEFAULT_AIM_ASSIST.presetId);
        expect(aimAssistPresetNamed(level, DEFAULT_AIM_ASSIST.presetId)).toBe(DEFAULT_AIM_ASSIST.presetId);
    });

    it('finds a preset a script registered, in its level only', () => {
        const level = {};
        registerAimAssistPresets(level, ['jsp:preset']);

        expect(aimAssistPresetNamed(level, 'jsp:preset')).toBe('jsp:preset');
        expect(aimAssistPresetNamed({}, 'jsp:preset')).toBeUndefined();
    });
});
