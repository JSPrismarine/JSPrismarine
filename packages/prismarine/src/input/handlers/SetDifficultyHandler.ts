import { Difficulty } from '@jsprismarine/minecraft';

import type { InputContext } from '../../player/context/HandlerContext';
import { changeDifficulty } from '../../world/difficultyChange';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The difficulties a player may pick, peaceful to hard. */
const isDifficulty = (value: number): value is Difficulty =>
    Number.isInteger(value) && value >= Difficulty.PEACEFUL && value <= Difficulty.HARD;

/**
 * Applies the difficulty a player picked on its options screen, for everyone.
 *
 * Only a player who may run `minecraft.command.difficulty` gets the change, as Java's
 * `handleChangeDifficulty` asks for the game master permission `/difficulty` needs. Anyone else,
 * and any value that is not a difficulty, is shown the server's own back, since its client already
 * moved its menu to what it asked for.
 * @javaSee ServerGamePacketListenerImpl.handleChangeDifficulty
 */
export default class SetDifficultyHandler implements IntentHandler<'setDifficulty'> {
    public static readonly Kind = 'setDifficulty';

    /** Applies the difficulty, or shows the sender the server's when the request is refused. */
    public handle(
        { difficulty }: Intent<'setDifficulty'>,
        { session, services, config, log, step }: InputContext
    ): undefined {
        const allowed = services.permissions.can(session).execute('minecraft.command.difficulty');
        if (!allowed || !isDifficulty(difficulty)) {
            log.debug(`${session.identity.name} asked for difficulty ${difficulty}, which they may not set`);
            step.output(session.presenter.showDifficulty(config.getDifficulty()));
            return;
        }

        // In this input's unit: the difficulty is written before this returns, and only the sends
        // are left to wait on.
        step.output(changeDifficulty(config, services.sessions.getSessions(), difficulty));
    }
}
