import type { Chat } from '../../chat/Chat';
import type PlayerSession from '../../player/PlayerSession';
import PlayerEvent from './PlayerEvent';

/**
 * Fired before the leave message is broadcast. Cancel to suppress the message.
 */
export default class PlayerLeaveMessageEvent extends PlayerEvent {
    private readonly chat;

    public constructor(session: PlayerSession, chat: Chat) {
        super(session);
        this.chat = chat;
    }

    /** The chat message that will be broadcast unless canceled. */
    public getChat(): Chat {
        return this.chat;
    }
}
