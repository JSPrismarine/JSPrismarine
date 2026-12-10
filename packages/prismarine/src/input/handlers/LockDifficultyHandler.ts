import type { InputContext } from '../../player/context/HandlerContext';
import { changeDifficultyLock } from '../../world/difficultyChange';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * Locks the difficulty a player locked on its options screen, for everyone.
 *
 * Only a player who may run `minecraft.command.difficulty` gets the change, as Java's
 * `handleLockDifficulty` asks for the game master permission `/difficulty` needs. A request from
 * anyone else is dropped without an answer, as Java drops it.
 * @javaSee ServerGamePacketListenerImpl.handleLockDifficulty
 */
export default class LockDifficultyHandler implements IntentHandler<'lockDifficulty'> {
    public static readonly Kind = 'lockDifficulty';

    /** Writes the lock and shows it to every player, or drops a request the player may not make. */
    public handle(
        { locked }: Intent<'lockDifficulty'>,
        { session, services, config, log, step }: InputContext
    ): undefined {
        if (!services.permissions.can(session).execute('minecraft.command.difficulty')) {
            log.debug(`${session.identity.name} asked to lock the difficulty, which they may not do`);
            return;
        }

        // In this input's unit: the lock is set before this returns, and only the config write
        // and the sends are left to wait on.
        step.output(changeDifficultyLock(config, services.sessions.getSessions(), locked));
    }
}
