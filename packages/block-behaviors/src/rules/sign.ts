/**
 * A sign's two faces and its wax, and the items Java applies to the face a player looks at: a
 * dye colors its text, a glow ink sac makes it glow, an ink sac takes the glow away, and
 * honeycomb waxes the sign against any more edits.
 *
 * The record keeps a face's color as Java's dye word, so a sign with no color is black and black
 * dye on it changes nothing, as Java's does. The server writes the record into Bedrock's own tags,
 * `FrontText` and `BackText` with their `Text`, `SignTextColor` and `IgnoreLighting`, and
 * `IsWaxed`, which is what a client draws.
 */
import type { HookActor, HookBlock, HookItem } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, bedrockSignTextColorOf } from '@jsprismarine/mapping';

import { bareName } from '../state';
import type { BlockEntityData } from '../world';

/** The block entity record field a sign's faces and wax are kept under. */
export const SIGN_FIELD = 'sign';

/** One face of a sign. */
export interface SignFace {
    readonly text: string;
    /** Java's dye word, `black` for a face nothing colored. */
    readonly color: string;
    readonly glowing: boolean;
}

/** A sign's two faces and whether honeycomb waxed it. */
export interface SignState {
    readonly waxed: boolean;
    readonly front: SignFace;
    readonly back: SignFace;
}

/** A face nobody wrote on or colored. */
export const BLANK_SIGN_FACE: SignFace = { text: '', color: 'black', glowing: false };

/** A sign as it is placed. */
export const BLANK_SIGN: SignState = { waxed: false, front: BLANK_SIGN_FACE, back: BLANK_SIGN_FACE };

const faceOf = (value: unknown): SignFace => {
    if (typeof value !== 'object' || value === null) return BLANK_SIGN_FACE;
    const text = 'text' in value && typeof value.text === 'string' ? value.text : '';
    const color = 'color' in value && typeof value.color === 'string' ? value.color : 'black';
    const glowing = 'glowing' in value && value.glowing === true;
    return { text, color, glowing };
};

/** The sign a block entity record holds, or a blank one for a record without it. */
export const signStateOf = (data: BlockEntityData | undefined): SignState => {
    const value = data?.[SIGN_FIELD];
    if (typeof value !== 'object' || value === null) return BLANK_SIGN;
    return {
        waxed: 'waxed' in value && value.waxed === true,
        front: faceOf('front' in value ? value.front : undefined),
        back: faceOf('back' in value ? value.back : undefined)
    };
};

/**
 * The way a sign's front faces, in degrees: a standing or ceiling sign's rotation in sixteenths
 * of a turn, and a wall sign's facing.
 *
 * @javaSee SignBlock.getYRotationDegrees
 */
const signYaw = (block: HookBlock): number | undefined => {
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    if (java.kind !== 'mapped') return undefined;
    const { rotation, facing } = java.java.properties;
    if (rotation !== undefined) return Number(rotation) * 22.5;
    const yaws: Readonly<Record<string, number>> = { south: 0, west: 90, north: 180, east: 270 };
    return facing === undefined ? undefined : yaws[facing];
};

/**
 * Whether a player looks at a sign's front face: the direction from the sign to the player is
 * within a quarter turn of the way the front faces.
 *
 * @javaSource SignBlockEntity.getSlotPlayerIsFacing
 */
export const facesFrontText = (block: HookBlock, player: HookActor): boolean => {
    const yaw = signYaw(block);
    if (yaw === undefined) return true;
    const dx = player.position.x - (block.position.x + 0.5);
    const dz = player.position.z - (block.position.z + 0.5);
    const toward = (Math.atan2(dz, dx) * 180) / Math.PI - 90;
    const difference = Math.abs(((((yaw - toward) % 360) + 540) % 360) - 180);
    return difference <= 90;
};

/**
 * The dye word of a held dye, Java's `DataComponents.DYE`, or undefined for anything else.
 *
 * @javaSee DataComponents.DYE
 */
const dyeOf = (item: HookItem | undefined): string | undefined => {
    const name = item === undefined ? undefined : /^(.+)_dye$/.exec(bareName(item.identifier))?.[1];
    return name !== undefined && bedrockSignTextColorOf(name) !== undefined ? name : undefined;
};

/** What applying a held item to a sign did: the new sign, and the sound it plays. */
export interface SignApplication {
    readonly sign: SignState;
    readonly sound: string;
}

/**
 * Applies a held item to the face of a sign a player looks at, as Java's `SignApplicator`s do: a
 * dye that changes the face's color, a glow ink sac on a face that does not glow and an ink sac on
 * one that does, each only to a face with text on it, and honeycomb to a sign not yet waxed. A
 * waxed sign takes nothing.
 *
 * @returns The changed sign and its sound, or undefined when the item does nothing, which leaves
 *   it in the hand.
 * @javaSource DyeItem.tryApplyToSign
 * @javaSource GlowInkSacItem.tryApplyToSign
 * @javaSource InkSacItem.tryApplyToSign
 * @javaSource HoneycombItem.tryApplyToSign
 */
export const applyToSign = (
    sign: SignState,
    front: boolean,
    item: HookItem | undefined
): SignApplication | undefined => {
    if (sign.waxed || item === undefined) return undefined;
    const side = front ? 'front' : 'back';
    const face = sign[side];
    const name = bareName(item.identifier);
    if (name === 'honeycomb') return { sign: { ...sign, waxed: true }, sound: 'copper.wax.on' };
    if (face.text.length === 0) return undefined;
    const withFace = (changed: SignFace): SignState => ({ ...sign, [side]: changed });
    const dye = dyeOf(item);
    if (dye !== undefined) {
        return dye === face.color ? undefined : { sign: withFace({ ...face, color: dye }), sound: 'sign.dye.use' };
    }
    if (name === 'glow_ink_sac' && !face.glowing) {
        return { sign: withFace({ ...face, glowing: true }), sound: 'sign.ink_sac.use' };
    }
    if (name === 'ink_sac' && face.glowing) {
        return { sign: withFace({ ...face, glowing: false }), sound: 'sign.ink_sac.use' };
    }
    return undefined;
};

/**
 * The lines a face holds, `SignText.LINES`.
 *
 * @javaSee SignText.LINES
 */
const SIGN_LINES = 4;

/**
 * The longest line a client may write, `ServerboundSignUpdatePacket.MAX_STRING_LENGTH`.
 *
 * @javaSee ServerboundSignUpdatePacket.MAX_STRING_LENGTH
 */
const SIGN_LINE_LENGTH = 384;

/** A face's text as a client wrote it, cut to the lines and line length Java keeps. */
const signText = (text: string): string =>
    text
        .split('\n')
        .slice(0, SIGN_LINES)
        .map((line) => line.slice(0, SIGN_LINE_LENGTH))
        .join('\n');

/**
 * The sign after a player wrote it, keeping each face's color and glow. A face left out keeps its
 * text, since a Java client sends only the face it edited. A waxed sign takes no edit.
 *
 * @param sign - The sign as it stands.
 * @param front - The front face's new text, or undefined to keep it.
 * @param back - The back face's new text, or undefined to keep it.
 * @returns The edited sign, or undefined for a waxed one.
 * @javaSee SignBlockEntity.updateSignText
 */
export const editSignText = (sign: SignState, front?: string, back?: string): SignState | undefined =>
    sign.waxed
        ? undefined
        : {
              ...sign,
              front: front === undefined ? sign.front : { ...sign.front, text: signText(front) },
              back: back === undefined ? sign.back : { ...sign.back, text: signText(back) }
          };
