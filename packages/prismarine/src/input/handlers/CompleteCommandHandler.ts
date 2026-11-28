import type { SessionContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player's client asked how the command line it is typing could go on.
 *
 * The command manager parses the line as the player would run it, so a player is offered only
 * the commands and the nodes it may use, and the answer goes to the asking player alone.
 */
export default class CompleteCommandHandler implements IntentHandler<'completeCommand'> {
    public static readonly Kind = 'completeCommand';

    /** Answers the request with the suggestions at the end of the line. */
    public async handle({ request, line }: Intent<'completeCommand'>, { session }: SessionContext): Promise<void> {
        const suggestions = await session.getServer().getCommandManager().suggest(session, line);
        await session.presenter.showCommandSuggestions(request, suggestions);
    }
}
