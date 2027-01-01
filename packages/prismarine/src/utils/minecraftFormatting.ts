import { BuildPlatform } from '@jsprismarine/minecraft';

/** Removes Minecraft `§` formatting codes, leaving the plain text. */
export const stripMinecraftCodes = (text: string): string => text.replaceAll(/§[0-9a-v]/gi, '');

/**
 * Removes the formatting codes from a name a Bedrock client shows in its server list.
 *
 * Ore UI draws the server list on every Bedrock platform, and it does not support color codes.
 * Worse, it does not even strip them: a MOTD of `&dWelcome` shows as the literal text `&dWelcome`,
 * and one of `§dWelcome` as `§dWelcome`. The client never hides a code, so the server has to send
 * plain text. Java Edition's server list does color `§` codes, so only Bedrock's answers go through
 * here.
 *
 * `&` counts as a code before the lowercase letters and digits that template shorthand reads as
 * one, which leaves `Q&A` and `Salt & Pepper` alone.
 */
export const stripServerListCodes = (text: string): string => stripMinecraftCodes(text).replaceAll(/&[0-9a-v]/g, '');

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
