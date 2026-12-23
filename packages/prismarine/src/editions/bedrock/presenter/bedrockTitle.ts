/** Titles, subtitles and the action bar in Bedrock's `SetTitle` packet. */
import { TitleType } from '@jsprismarine/minecraft';
import SetTitlePacket from '@jsprismarine/protocol/bedrock/packet/SetTitlePacket';
import { toBedrockText, toRawMessage } from '@jsprismarine/text/bedrock';
import type { TextComponent } from '@jsprismarine/text/component';

import type { ShownTitle } from '../../../player/presenter/SessionPresenter';

/**
 * The title slot each form writes.
 *
 * Two of them per slot: `/titleraw` sends a `rawtext` object, and the client
 * only parses one in the `*_TEXT_OBJECT` types, so the raw flag picks the
 * second column rather than being written into the text.
 */
const TITLE_TYPES: Readonly<Record<'title' | 'subtitle' | 'actionbar', readonly [plain: TitleType, raw: TitleType]>> = {
    title: [TitleType.TITLE, TitleType.TITLE_TEXT_OBJECT],
    subtitle: [TitleType.SUBTITLE, TitleType.SUBTITLE_TEXT_OBJECT],
    actionbar: [TitleType.ACTIONBAR, TitleType.ACTIONBAR_TEXT_OBJECT]
};

/** Whether a component holds content Bedrock cannot render as plain text: a score, selector,
 * keybind or NBT reference. Such content must travel as a `rawtext` object in a `*_TEXT_OBJECT`
 * title type, or the client shows nothing for it. */
const hasStructuredContent = (component: TextComponent): boolean => {
    if (typeof component === 'string') return false;
    if (
        'translate' in component ||
        'score' in component ||
        'selector' in component ||
        'keybind' in component ||
        'nbt' in component
    )
        return true;
    return (component.extra ?? []).some(hasStructuredContent);
};

/**
 * One title instruction as the packet carries it.
 *
 * `clear`, `reset` and `times` write no text, which is why the instruction is
 * a union rather than a kind plus a string: a `times` form sent as text is a
 * title reading "20".
 * @param title - The instruction.
 * @returns The packet.
 */
export const titlePacketOf = (title: ShownTitle): SetTitlePacket => {
    const packet = new SetTitlePacket();
    switch (title.kind) {
        case 'clear':
            packet.titleType = TitleType.CLEAR;
            return packet;

        case 'reset':
            packet.titleType = TitleType.RESET;
            return packet;

        case 'times':
            packet.titleType = TitleType.TIMES;
            packet.fadeInTime = title.fadeIn;
            packet.stayTime = title.stay;
            packet.fadeOutTime = title.fadeOut;
            return packet;

        default:
            const text = title.text;
            const isTranslatedComponent = typeof text !== 'string' && 'translate' in text;
            // Score, selector, keybind and NBT content have no plain-text form Bedrock can show,
            // so they must travel as a `rawtext` object in a `*_TEXT_OBJECT` title type.
            const structured = typeof text !== 'string' && hasStructuredContent(text);
            // Bedrock only parses translations in the `*_TEXT_OBJECT` title types, so a component
            // containing a translation must go there; plain literal components keep the plain type.
            packet.titleType =
                title.raw === true || isTranslatedComponent || structured
                    ? TITLE_TYPES[title.kind][1]
                    : TITLE_TYPES[title.kind][0];
            packet.titleText =
                typeof text === 'string'
                    ? text
                    : title.raw === true || isTranslatedComponent || structured
                      ? JSON.stringify(toRawMessage(text))
                      : toBedrockText(text);
            return packet;
    }
};
