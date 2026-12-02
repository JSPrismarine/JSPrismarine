import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/**
 * The player's client moved the vehicle the player steers. The vehicle goes where the client
 * says; a move of more than ten blocks puts the client's vehicle back where the server holds it,
 * and a player steering nothing changes nothing.
 */
export default class MoveVehicleHandler implements IntentHandler<'moveVehicle'> {
    public static readonly Kind = 'moveVehicle';

    /** Moves the vehicle, or puts the client's back. */
    public handle(pose: Intent<'moveVehicle'>, { session, log, step }: InputContext): undefined {
        const runtime = session.getWorld().dataEntities().runtime;
        const playerId = Number(session.runtimeId);
        const outcome = runtime.moveControlledVehicle(playerId, pose);
        if (outcome !== 'refused') return;

        const vehicleId = runtime.vehicleIdOf(playerId);
        const vehicle = vehicleId === undefined ? undefined : runtime.byId(vehicleId);
        if (vehicle === undefined) return;
        log.verbose(`Put ${session.identity.name}'s vehicle back: it moved more than ten blocks at once`);
        const { x, y, z } = vehicle.position;
        step.output(
            session.presenter.showVehiclePosition(BigInt(vehicle.id), {
                position: { x, y, z },
                yaw: vehicle.body.yaw,
                pitch: vehicle.body.pitch
            })
        );
    }
}
