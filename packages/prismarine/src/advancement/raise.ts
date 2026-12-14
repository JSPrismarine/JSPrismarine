/**
 * The one way a game event reaches the advancement engine.
 *
 * `engine.raise(trigger, event, progress)` is the engine's whole seam, and
 * this is the whole of the server's side of it: find the content, find the
 * player's progress, raise, and announce whatever completed. Every trigger
 * helper in `triggers.ts` goes through here, so the questions that have one
 * answer - what a completion is announced as, what a player in spectator
 * earns - are answered once.
 *
 * Raising is synchronous and deliberately so. The engine evaluates in the
 * caller's tick and the biggest vanilla bucket is 1914 criteria at well under
 * a microsecond each, so a raise costs the caller something it can afford;
 * deferring would mean an event whose world has already moved on by the time
 * its conditions are evaluated.
 */
import type { TriggerEvents, TriggerName } from '@jsprismarine/advancements';

import type Server from '../Server';
import { advancementsOf } from './progress';
import { isRecord } from '../utils/isRecord';
import { SHOW_ADVANCEMENT_MESSAGES, gameRuleValue } from '../content/world/gameRules';
import type { GameRuleStore } from '../content/world/gameRules';
import type { KeyedPlayerHolder } from '../keyedPlayer';
import type { JavaEnglish } from './javaEnglish';
import type { SessionPresenter } from '../player/presenter/SessionPresenter';

/** A player who hears an announcement: its session, whose presenter words it for its edition. */
export interface AnnouncementRecipient {
    readonly presenter: Pick<SessionPresenter, 'showAdvancementMade'>;
}

/** The world an announcement goes out to. */
export interface AnnouncingWorld {
    /** The rules of the level the world belongs to; `show_advancement_messages` is one. */
    getGameRuleManager(): GameRuleStore;
    getViewers(): readonly AnnouncementRecipient[];
}

/**
 * What a raise reads of the player who earned something: the key and the server its progress is
 * found by, the name an announcement carries, and the world whose players hear it.
 */
export interface RaisingPlayer extends KeyedPlayerHolder {
    getName(): string;
    getWorld(): AnnouncingWorld;
    /** The player's own client, which is told what the player earned. */
    readonly presenter: Pick<SessionPresenter, 'showAdvancementEarned'>;
}

/**
 * Raises one trigger for one player and announces whatever it completed.
 * @param player - Who the event happened to.
 * @param trigger - The trigger the event is.
 * @param event - What the trigger's conditions read.
 */
export const raiseAdvancement = <K extends TriggerName>(
    player: RaisingPlayer,
    trigger: K,
    event: TriggerEvents[K]
): void => {
    const keyed = player.keyed();
    const completed = keyed.server.getContent().advancements.raise(trigger, event, advancementsOf(keyed));
    for (const id of completed) {
        void announce(player, keyed.server, id);
        // A client the join told that achievements are off ignores the award.
        void player.presenter.showAdvancementEarned(id);
    }
};

/**
 * Something that raises one trigger for one player: {@link raiseAdvancement}, or a caller's
 * stand-in that holds the raise until its outcome is known.
 */
export type AdvancementRaiser = typeof raiseAdvancement;

/**
 * Tells the world that somebody earned something.
 *
 * Each recipient's presenter words the line for its edition: a Java client gets vanilla's
 * `chat.type.advancement.<frame>` and looks the title's key up itself, and a Bedrock client, which
 * has no string for a Java title's key, gets `chat.type.achievement` with the title in English. The
 * server names it in English from Java's own strings, and falls back to the key, or to the
 * advancement id when the title carries neither a key nor text.
 *
 * Nothing goes out when the world's `show_advancement_messages` rule is off, which is on unless the
 * world says otherwise. Only the announcement is skipped: the toast and the rewards are the
 * award's, not this.
 *
 * @javaSee PlayerAdvancements.award
 */
const announce = async (player: RaisingPlayer, server: Server, id: string): Promise<void> => {
    const advancement = server.getContent().advancements.get(id);
    const display = advancement?.display;
    if (display?.announceToChat === false || display === undefined) return;
    if (gameRuleValue(player.getWorld().getGameRuleManager(), SHOW_ADVANCEMENT_MESSAGES) === false) return;

    const made = { player: player.getName(), display, name: titleOf(display.title, server.getJavaEnglish()) ?? id };
    await Promise.all(
        player
            .getWorld()
            .getViewers()
            .map((recipient) => recipient.presenter.showAdvancementMade(made))
    );
};

/**
 * A readable name out of a chat component, which the engine keeps as the JSON
 * it parsed. Turning a component into text belongs to a text layer this server
 * does not have yet, so this takes the one field that is already a string, and
 * a `translate` key's English text when Java's strings have it.
 */
const titleOf = (title: unknown, english: JavaEnglish): string | undefined => {
    if (typeof title === 'string') return title;
    if (!isRecord(title)) return undefined;
    if (typeof title.text === 'string') return title.text;
    if (typeof title.translate !== 'string') return undefined;
    return english.get(title.translate) ?? title.translate;
};
