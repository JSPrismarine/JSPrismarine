import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * A command line the player issued.
 *
 * The command manager checks the sender's permission, so a player who may not run `/gamerule`
 * cannot change a world setting from a menu either, and sends the command's messages to the
 * player itself. A line the client numbered is then answered with whether it ran.
 */
export default class RunCommandHandler implements IntentHandler<'runCommand'> {
    public static readonly Kind = 'runCommand';

    /** Dispatches the command line as the player who sent it, and answers a numbered request. */
    public handle(
        { command, request }: Intent<'runCommand'>,
        { session, config, services, step }: InputContext
    ): undefined {
        // The command runs in this input's unit and queues what it says before the answer goes
        // out; what it started and has not finished, such as a kick, is the step's to finish.
        const { ran, settled } = services.commands.runCommand(session, session, command);
        step.output(settled);
        if (request === undefined) return;
        step.output(
            session.presenter.showCommandOutcome({
                request,
                line: command,
                ran,
                achievements: config.getXboxAchievements()
            })
        );
    }
}
