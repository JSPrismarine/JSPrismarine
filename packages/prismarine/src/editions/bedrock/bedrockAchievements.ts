/**
 * The Xbox achievements a server awards a Bedrock player for the Java advancement of the same name.
 *
 * A client unlocks most achievements from what it sees itself. The ones 1.26.60 added, numbered
 * 118 to 127, are awarded by the server through `AwardAchievement` instead, and four of them
 * share their name and their condition with a Java advancement this server already tracks.
 */
import { AchievementId } from '@jsprismarine/protocol';

/** Each Java advancement id that earns a Bedrock achievement, and the achievement. */
export const BEDROCK_ACHIEVEMENTS: ReadonlyMap<string, AchievementId> = new Map([
    // "Smelt an iron ingot".
    ['minecraft:story/smelt_iron', AchievementId.AcquireHardware],
    // "Construct a better pickaxe".
    ['minecraft:story/upgrade_tools', AchievementId.GettingAnUpgrade],
    // "Acquire diamonds".
    ['minecraft:story/mine_diamond', AchievementId.Diamonds],
    // "Kill any hostile monster".
    ['minecraft:adventure/kill_a_mob', AchievementId.MonsterHunter]
]);
