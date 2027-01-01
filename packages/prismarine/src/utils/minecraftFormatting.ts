import { BuildPlatform } from '@jsprismarine/minecraft';

/** Removes Minecraft `§` formatting codes, leaving the plain text. */
export const stripMinecraftCodes = (text: string): string => text.replaceAll(/§[0-9a-v]/gi, '');

/**
 * Whether a client on this platform renders `§` formatting codes as literal text instead of
 * styling. Mobile Bedrock clients use Ore UI, which does not render these codes.
 * @param os - The client platform, as `Device.os` / `BuildPlatform`.
 */
export const rendersMinecraftCodesLiterally = (os: number | undefined): boolean =>
    os === BuildPlatform.GOOGLE || os === BuildPlatform.IOS || os === BuildPlatform.AMAZON;

/** Formats text for a client, stripping `§` codes when the client cannot render them. */
export const formatMinecraftTextForClient = (text: string, os: number | undefined): string =>
    rendersMinecraftCodesLiterally(os) ? stripMinecraftCodes(text) : text;
