/**
 * The advancements a player is shown, as `Update Advancements` carries them.
 */
import type { AdvancementFrame } from '@jsprismarine/advancements';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { JavaAdvancementFrame } from '@jsprismarine/protocol/java/packet/play';
import type { UpdateAdvancements } from '@jsprismarine/protocol/java/packet/play';
import type { JavaRegistry } from '@jsprismarine/protocol/java/versions/javaRegistry';

import type { ShownAdvancements } from '../../advancement/shown';
import { javaComponentTextOf } from './javaItemComponents';

/** The frame each of the model's frames is on the wire. */
const FRAMES: Readonly<Record<AdvancementFrame, JavaAdvancementFrame>> = {
    task: JavaAdvancementFrame.Task,
    challenge: JavaAdvancementFrame.Challenge,
    goal: JavaAdvancementFrame.Goal
};

/** The item an advancement whose item the release lacks is drawn with. */
const MISSING_ICON = 'minecraft:barrier';

/**
 * The change as the packet's payload. An icon's data components are not sent, so an icon is the
 * plain item, and a title that is no text component shows as nothing.
 * @param change - What changed of the advancements the player is shown.
 * @param items - The items of the release the connection speaks, which name each icon.
 * @returns The payload, with toasts on as vanilla's player tick sends it.
 * @javaSee ClientboundUpdateAdvancementsPacket.STREAM_CODEC
 */
export const javaAdvancementsOf = (
    { reset, added, removed, progress }: ShownAdvancements,
    items: JavaRegistry
): JavaPayload<typeof UpdateAdvancements> => ({
    reset,
    added: added.map(({ id, parent, display, requirements, sendsTelemetryEvent }) => ({
        id,
        parent: parent ?? null,
        display:
            display === undefined
                ? null
                : {
                      title: javaComponentTextOf(display.title) ?? '',
                      description: javaComponentTextOf(display.description) ?? '',
                      icon: {
                          item: items.idOf(display.icon.id) ?? items.idOf(MISSING_ICON) ?? 0,
                          count: Math.max(1, display.icon.count)
                      },
                      frame: FRAMES[display.frame],
                      background: display.background ?? null,
                      showToast: display.showToast,
                      hidden: display.hidden
                  },
        requirements: requirements.map((group) => [...group]),
        sendsTelemetryEvent,
        x: display?.x ?? 0,
        y: display?.y ?? 0
    })),
    removed: [...removed],
    progress: progress.map(({ id, criteria }) => ({
        id,
        criteria: criteria.map(({ name, obtained }) => ({
            name,
            obtained: obtained === null ? null : BigInt(obtained)
        }))
    })),
    showAdvancements: true
});
