import type { HandlerServices, InputContext } from '../player/context/HandlerContext';
import type PlayerSession from '../player/PlayerSession';
import type Server from '../Server';
import { builtInIntents } from './handlerContext.test.helper';
import { stub } from './stub.test.helper';

/**
 * An input-lane handler's context over a test's `Server` double, with a step that keeps what the
 * handler hands it.
 *
 * For the tests that built a server for a handler before it took a context. Each part is read
 * from the server when the handler uses it, as the server's own contexts are, so a double that
 * leaves a part out fails only a handler that reads it. The services are the ones the movement,
 * action and inventory handlers read.
 *
 * @returns The context, and `settled`, which waits for the outputs, as the transport finishes
 *   them after the step.
 */
export const serverInputContext = (server: Server, session: PlayerSession) => {
    const outputs: Promise<void>[] = [];
    const services = stub<HandlerServices>({});
    Object.defineProperties(services, {
        events: { get: () => server.getKernel().events },
        content: { get: () => server.getContent() },
        contentWorld: { get: () => server.getContentWorld() },
        creativeInventory: { get: () => server.getCreativeInventory() },
        random: { value: () => server.getRandom()() },
        // The built-in intent handlers, which a packet handler hands what it decodes to.
        intents: { value: builtInIntents() }
    });
    const context: InputContext = {
        session,
        get log() {
            return server.getLogger();
        },
        get config() {
            return server.getConfig();
        },
        services,
        step: {
            get tick() {
                return server.getTick();
            },
            output: (send) => void outputs.push(send)
        }
    };
    const settled = async () => {
        await Promise.all(outputs);
    };
    return { context, outputs, settled };
};
