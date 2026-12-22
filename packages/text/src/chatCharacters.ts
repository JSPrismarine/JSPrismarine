/**
 * Whether a character may appear in a chat line: anything but the section sign, the delete
 * character and the C0 controls below the space. A relayed line goes out under the sender's name,
 * so a newline or a lone section sign would let a player draw a second line that looks like
 * somebody else said it, and nothing typed into a chat box produces the others.
 * @param character - One character, a whole code point.
 * @returns Whether a chat line may hold it.
 * @javaSource StringUtil.isAllowedChatCharacter
 */
export const isAllowedChatCharacter = (character: string): boolean => {
    const code = character.codePointAt(0) ?? 0;
    return code !== 0xa7 && code >= 0x20 && code !== 0x7f;
};
