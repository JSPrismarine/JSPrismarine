import type { TextComponent } from '@jsprismarine/text/component';

import type { CommandExecutor } from '../command/CommandExecutor';
import type { MessageKind } from '../player/presenter/SessionPresenter';

/**
 * How a chat is shown. The values are the Bedrock `TextPacketType` numbers each kind went out as
 * when the enum was written, and stay so code that stored or compared them keeps working.
 *
 * `RAW` is a line the server has already formatted. `CHAT` is a player's own message: the
 * client draws `<name>` in front of it from the author the packet names, and offers to mute
 * or report that author by XUID.
 */
/**
 * A message's signature, as its sender's client made it in a chat session: the session, the
 * message's place in the session's chain, when it was sent and its salt, the signature itself and
 * the signatures of the messages the sender had seen, which the signature covers. Plain data, so
 * the message can be relayed to a client that checks it.
 */
export interface ChatSignature {
    readonly sessionId: string;
    readonly index: number;
    /** When the message was sent, in milliseconds since the epoch. */
    readonly timestamp: bigint;
    readonly salt: bigint;
    readonly signature: Uint8Array;
    readonly lastSeen: readonly Uint8Array[];
}

/** What a chat line is, which decides how a client shows it. */
export enum ChatType {
    RAW = 0,
    CHAT = 1,
    TRANSLATION = 2,
    SYSTEM = 6,
    ANNOUNCEMENT = 8
}

/** The message kind each kind of chat is shown as. */
export const CHAT_MESSAGE_KIND: Readonly<Record<ChatType, MessageKind>> = {
    [ChatType.RAW]: 'raw',
    [ChatType.CHAT]: 'chat',
    [ChatType.TRANSLATION]: 'translation',
    [ChatType.SYSTEM]: 'system',
    [ChatType.ANNOUNCEMENT]: 'announcement'
};

/**
 * One message on its way to the players and the console.
 *
 * The type defaults to `RAW`, a line sent as written. Pass `CHAT` for a message a player
 * typed: the sender is then its author on the client, so the message itself carries no name.
 */
export class Chat {
    private readonly channel: string;
    private readonly sender: CommandExecutor;
    private readonly message: string;
    private readonly parameters: string[];
    private readonly needsTranslation: boolean;
    private readonly type: ChatType;
    private readonly signature: ChatSignature | undefined;
    private readonly component: TextComponent | undefined;

    public constructor({
        channel,
        component,
        message,
        needsTranslation,
        parameters,
        sender,
        signature,
        type
    }: {
        channel?: string;
        /** The rich text form, which the console and presenters prefer over `message`. */
        component?: TextComponent;
        message: string;
        needsTranslation?: boolean;
        parameters?: string[];
        sender: CommandExecutor;
        /** The sender's signature, for a player's own chat that its client signed. */
        signature?: ChatSignature;
        type?: ChatType;
    }) {
        this.channel = channel ?? '*.everyone';
        this.message = message;
        // Clients translate for themselves; the console renders through `consoleTextOf`.
        this.needsTranslation = needsTranslation ?? false;
        this.parameters = parameters ?? [];
        this.sender = sender;
        this.type = type ?? ChatType.RAW;
        this.signature = signature;
        this.component = component;
    }

    /** The sender's signature, for a player's own chat that its client signed. */
    public getSignature(): ChatSignature | undefined {
        return this.signature;
    }

    public getChannel(): string {
        return this.channel;
    }

    public getSender() {
        return this.sender;
    }

    public getMessage(): string {
        return this.message;
    }

    public getParameters(): string[] {
        return this.parameters;
    }

    public isNeedsTranslation(): boolean {
        return this.needsTranslation;
    }

    public getType(): ChatType {
        return this.type;
    }

    /** The rich text form, or undefined for a line that is only a string. */
    public getComponent(): TextComponent | undefined {
        return this.component;
    }
}
