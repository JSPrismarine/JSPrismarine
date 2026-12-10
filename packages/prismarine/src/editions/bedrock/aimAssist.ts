/**
 * Each player's camera aim assist, as Bedrock Dedicated Server keeps it.
 *
 * The server holds two things for a player. The first is whether the client allows aim assist,
 * which is the `Allow aim assist` flag of the last `ClientCameraAimAssistPacket` it sent and false
 * before the first. The second is the settings `/aimassist set` or a script's
 * `PlayerAimAssist.set` last applied, which `/aimassist clear` and a script's `set()` remove.
 *
 * A client's report changes the flag whatever its action is. A report with the `CLEAR` action is
 * also answered with the player's settings when the client allows aim assist and the player has
 * some, and with a clear otherwise. A report with the other action is not answered.
 * @bdsSee aim-assist
 */
import CameraAimAssistPacket, {
    CameraAimAssistAction,
    CameraAimAssistTargetMode
} from '@jsprismarine/protocol/bedrock/packet/CameraAimAssistPacket';
import Vec2 from '@jsprismarine/protocol/bedrock/structure/Vec2';

import { vanillaAimAssist } from './cameraJoinPackets';

/** The aim assist a player has: the preset, and the volume around the crosshair it searches. */
export interface AimAssistSettings {
    /** A preset of the level's aim assist registry. */
    readonly presetId: string;
    /** The horizontal (x) and vertical (y) angles, in degrees, the `angle` mode searches. */
    readonly viewAngle: { readonly x: number; readonly y: number };
    /** How far, in blocks, the `distance` mode searches. */
    readonly distance: number;
    readonly targetMode: 'angle' | 'distance';
}

/** What `/aimassist set` and `PlayerAimAssist.set` use for a value they are not given. */
export const DEFAULT_AIM_ASSIST: AimAssistSettings = {
    presetId: 'minecraft:aim_assist_default',
    viewAngle: { x: 50, y: 50 },
    distance: 8.5,
    targetMode: 'angle'
};

/** The values a clear carries in the fields the client ignores. */
const CLEARED = { viewAngle: { x: 30, y: 45 }, distance: 5.7 } as const;

interface AimAssistState {
    allowed: boolean;
    settings?: AimAssistSettings;
}

/** Each player's state, by its session. */
const states = new WeakMap<object, AimAssistState>();

const stateOf = (player: object): AimAssistState => {
    const found = states.get(player) ?? { allowed: false };
    states.set(player, found);
    return found;
};

/** The presets scripts registered in each level, beside the vanilla ones. */
const registered = new WeakMap<object, Set<string>>();

/** The packet that gives a client `settings`, or clears its aim assist when there are none. */
export const aimAssistPacketOf = (settings: AimAssistSettings | undefined): CameraAimAssistPacket =>
    new CameraAimAssistPacket({
        presetId: settings?.presetId ?? '',
        viewAngle: new Vec2((settings ?? CLEARED).viewAngle.x, (settings ?? CLEARED).viewAngle.y),
        distance: (settings ?? CLEARED).distance,
        targetMode:
            settings?.targetMode === 'distance' ? CameraAimAssistTargetMode.DISTANCE : CameraAimAssistTargetMode.ANGLE,
        action: settings === undefined ? CameraAimAssistAction.CLEAR : CameraAimAssistAction.SET,
        showDebugRender: false
    });

/** Whether the player's client last reported that it allows aim assist. */
export const aimAssistAllowed = (player: object): boolean => states.get(player)?.allowed ?? false;

/** The settings the player has, or undefined for a player with no aim assist. */
export const aimAssistSettingsOf = (player: object): AimAssistSettings | undefined => states.get(player)?.settings;

/**
 * Gives a player aim assist settings, or removes them.
 * @param player - The player's session.
 * @param settings - The settings, or undefined to clear them.
 * @returns The packet that tells the player's client.
 */
export const setAimAssist = (player: object, settings: AimAssistSettings | undefined): CameraAimAssistPacket => {
    const state = stateOf(player);
    if (settings === undefined) delete state.settings;
    else state.settings = settings;
    return aimAssistPacketOf(settings);
};

/**
 * Applies a client's `ClientCameraAimAssistPacket`.
 * @param player - The player's session.
 * @param report - Whether the report's action is `CLEAR`, and its `Allow aim assist` flag.
 * @returns The packet that answers the report, or undefined for a report with no answer.
 */
export const reportAimAssist = (
    player: object,
    report: { readonly clear: boolean; readonly allowed: boolean }
): CameraAimAssistPacket | undefined => {
    const state = stateOf(player);
    state.allowed = report.allowed;
    if (!report.clear) return undefined;
    return aimAssistPacketOf(report.allowed ? state.settings : undefined);
};

/** Records presets a script registered in a level, which `/aimassist` then accepts there. */
export const registerAimAssistPresets = (level: object, identifiers: readonly string[]): void => {
    const known = registered.get(level) ?? new Set<string>();
    registered.set(level, known);
    for (const identifier of identifiers) known.add(identifier);
};

/**
 * The preset of a level's aim assist registry a command names.
 * @param level - The level.
 * @param name - The name as typed; one without a namespace is read in `minecraft`.
 * @returns The preset's identifier, or undefined when the registry has no such preset.
 */
export const aimAssistPresetNamed = (level: object, name: string): string | undefined => {
    const identifier = name.includes(':') ? name : `minecraft:${name}`;
    const known =
        vanillaAimAssist().presets.some((preset) => preset.identifier === identifier) ||
        registered.get(level)?.has(identifier) === true;
    return known ? identifier : undefined;
};
