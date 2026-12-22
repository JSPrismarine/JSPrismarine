/** Renders a message a command sent as the string its client sees: a plain string as-is, a
 * component as its Bedrock `§` rendering, useful for test fixtures that capture feedback.
 * @param message - The message a command sent.
 * @returns The visible text.
 */
export const messageTextOf = (message: string | TextComponent): string =>
    typeof message === 'string' ? message : toBedrockText(message);

import type { TextComponent } from './component';
import { toBedrockText } from './bedrock';
