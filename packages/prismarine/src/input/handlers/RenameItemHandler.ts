import { Gametype, WindowTypes } from '@jsprismarine/minecraft';

import { showAnvilResult } from '../../enchantment/anvil';
import type { InputContext } from '../../player/context/HandlerContext';
import type { Intent } from '../Intent';
import type { IntentHandler } from '../IntentHandler';

/** The longest name an anvil takes. */
const MAX_NAME_LENGTH = 50;

/**
 * The name with every character a chat line may not hold taken out: the section sign, the
 * delete character and the control characters.
 * @javaSee StringUtil.filterText(Ljava/lang/String;)Ljava/lang/String;
 * @javaSource StringUtil.isAllowedChatCharacter
 */
const filteredName = (name: string): string =>
    Array.from(name)
        .filter((char) => char !== '§' && char >= ' ' && char !== '\u007f')
        .join('');

/**
 * The player typed a name into an open anvil's field.
 *
 * The name is kept on the anvil's window, and the result is worked out again and shown with its
 * cost. A name longer than an anvil takes, once filtered, changes nothing, as vanilla's does. A
 * name with no anvil open is dropped.
 * @javaSource AnvilMenu.setItemName
 */
export default class RenameItemHandler implements IntentHandler<'renameItem'> {
    public static readonly Kind = 'renameItem';

    /** Keeps the name and shows the anvil's result for it. */
    public handle({ name }: Intent<'renameItem'>, { session, step, services }: InputContext): undefined {
        const open = session.getOpenBlockContainer();
        if (open?.screen !== WindowTypes.ANVIL) return;
        const filtered = filteredName(name);
        if (filtered.length > MAX_NAME_LENGTH || filtered === open.typedName) return;

        open.typedName = filtered;
        step.output(
            showAnvilResult(
                session,
                open,
                services.content.enchantments,
                session.getPlayer().gamemode === Gametype.CREATIVE
            )
        );
    }
}
