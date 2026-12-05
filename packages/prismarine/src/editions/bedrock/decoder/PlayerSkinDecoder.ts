import type Skin from '@jsprismarine/protocol/bedrock/wire/structures/skin/Skin';
import type SkinImage from '@jsprismarine/protocol/bedrock/wire/structures/skin/SkinImage';
import type PlayerSkinPacket from '@jsprismarine/protocol/bedrock/packet/PlayerSkinPacket';

import type { Intent } from '../../../input/Intent';
import type { DecodeView } from './DecodeView';
import type { PacketDecoder } from './PacketDecoder';

/** The largest `Width` or `Height` the `SkinImage` schema allows. */
const MAX_IMAGE_SIDE = 4096;

/** A `SkinImage` pixel is RGBA. */
const BYTES_PER_PIXEL = 4;

/**
 * Why an image cannot go back out to other clients, or null when it can.
 *
 * `ImageBytes` is a list of its own beside `Width` and `Height`, so a client can send a size
 * the bytes do not fill. gophertunnel refuses such a skin outright, and a client handed one
 * has no pixels to draw where the size says there are some.
 */
const imageProblem = (image: SkinImage, name: string): string | null => {
    if (image.width > MAX_IMAGE_SIDE || image.height > MAX_IMAGE_SIDE) {
        return `${name} is ${image.width}x${image.height}, more than ${MAX_IMAGE_SIDE} a side`;
    }

    const expected = image.width * image.height * BYTES_PER_PIXEL;
    if (image.data.byteLength !== expected) {
        return `${name} has ${image.data.byteLength} bytes for ${image.width}x${image.height}, which needs ${expected}`;
    }

    return null;
};

const parsesAsJson = (text: string): boolean => {
    try {
        JSON.parse(text);
        return true;
    } catch {
        return false;
    }
};

/**
 * Why a skin cannot be relayed, or null when every image fills its size and the geometry
 * parses.
 *
 * `GeometryData` is a `Json::Value`; the docs ask the receiver to verify it parses as JSON.
 * An empty string is a skin without geometry of its own, which the player list sends for
 * every login skin that came without one, so it passes.
 */
const skinProblem = (skin: Skin): string | null => {
    const images: Array<[SkinImage, string]> = [
        [skin.getImage(), 'skin image'],
        [skin.getCape().getImage(), 'cape image'],
        ...[...skin.getAnimations()].map((animation, index): [SkinImage, string] => [
            animation.getImage(),
            `animation ${index}`
        ])
    ];
    for (const [image, name] of images) {
        const problem = imageProblem(image, name);
        if (problem !== null) return problem;
    }

    const geometry = skin.getGeometry();
    if (geometry !== '' && !parsesAsJson(geometry)) return 'geometry data is not JSON';

    return null;
};

/**
 * A client changing its skin mid-session, as `changeSkin`.
 *
 * A skin whose image bytes do not fill its size, whose image is more than 4096 pixels a side, or
 * whose geometry is not JSON decodes to nothing: the other clients would be left to reject it.
 */
export default class PlayerSkinDecoder implements PacketDecoder<PlayerSkinPacket, 'changeSkin'> {
    public static readonly PacketName = 'PlayerSkinPacket';
    public readonly phases = ['play'] as const;
    public readonly intents = ['changeSkin'] as const;

    /** Decodes the skin, or nothing for one other clients could not draw. */
    public decode(packet: PlayerSkinPacket, { name, log }: DecodeView): readonly Intent<'changeSkin'>[] {
        const problem = skinProblem(packet.skin);
        if (problem !== null) {
            log.debug(`Dropped skin change from §b${name}§r: ${problem}`);
            return [];
        }
        return [
            {
                kind: 'changeSkin',
                uuid: packet.uuid.toString(),
                skin: packet.skin,
                skinName: packet.newSkinName,
                previousSkinName: packet.oldSkinName
            }
        ];
    }
}
