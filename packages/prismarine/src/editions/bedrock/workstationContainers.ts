/**
 * The `Container Name` a Bedrock client gives each slot a workstation keeps for the player, by
 * the screen that owns it.
 *
 * The slots are the ones `inventory/workstationTakes.ts` takes results out of, numbered from 0 in
 * {@link import('../../player/PlayerSession').OpenBlockContainer.inputs}. An `ItemStackRequest`
 * names each by a container of its own, and the answer names it back the same way.
 */
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';

import type { OpenBlockContainer } from '../../player/PlayerSession';

/** Which workstation slot each `ContainerUiId` names, by the screen that owns it. */
const SLOT_IDS: Partial<Record<WindowTypes, readonly number[]>> = {
    [WindowTypes.ENCHANTMENT]: [ContainerUiId.ENCHANTING_INPUT_CONTAINER, ContainerUiId.ENCHANTING_MATERIAL_CONTAINER],
    [WindowTypes.ANVIL]: [ContainerUiId.ANVIL_INPUT_CONTAINER, ContainerUiId.ANVIL_MATERIAL_CONTAINER],
    [WindowTypes.TRADE]: [ContainerUiId.TRADE2_INGREDIENT1_CONTAINER, ContainerUiId.TRADE2_INGREDIENT2_CONTAINER],
    [WindowTypes.STONECUTTER]: [ContainerUiId.STONECUTTER_INPUT_CONTAINER],
    [WindowTypes.BEACON]: [ContainerUiId.BEACON_PAYMENT_CONTAINER],
    [WindowTypes.GRINDSTONE]: [ContainerUiId.GRINDSTONE_INPUT_CONTAINER, ContainerUiId.GRINDSTONE_ADDITIONAL_CONTAINER],
    [WindowTypes.LOOM]: [
        ContainerUiId.LOOM_INPUT_CONTAINER,
        ContainerUiId.LOOM_DYE_CONTAINER,
        ContainerUiId.LOOM_MATERIAL_CONTAINER
    ],
    [WindowTypes.SMITHING_TABLE]: [
        ContainerUiId.SMITHING_TABLE_TEMPLATE_CONTAINER,
        ContainerUiId.SMITHING_TABLE_INPUT_CONTAINER,
        ContainerUiId.SMITHING_TABLE_MATERIAL_CONTAINER
    ]
};

/**
 * The workstation slot a container name points at, or null when it points at none.
 *
 * @param open - The block container the session has open, or undefined when it has none.
 * @param containerId - The `Container Name` byte off the request.
 */
export const workstationSlotOf = (open: OpenBlockContainer | undefined, containerId: number): number | null => {
    const ids = open === undefined ? undefined : SLOT_IDS[open.screen];
    if (ids === undefined) return null;

    const slot = ids.indexOf(containerId);
    return slot === -1 ? null : slot;
};

/** The `Container Name` the client knows one workstation slot by, for the response. */
export const workstationContainerId = (open: OpenBlockContainer, slot: number): number =>
    SLOT_IDS[open.screen]?.[slot] ?? ContainerUiId.ANVIL_INPUT_CONTAINER;
