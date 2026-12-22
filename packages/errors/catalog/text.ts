import { defineErrors } from './defineErrors';

/** The errors `@jsprismarine/text` throws. */
export const TextErrors = defineErrors('text', {
    /**
     * A text component has a field that is missing, unknown or of the wrong type, such as a click
     * action the server does not know, a link that is neither `http` nor `https`, or a command
     * holding a `§`. A Java Edition client disconnects when it reads such a component, so the server
     * refuses it before sending anything. `path` names the field to correct.
     */
    InvalidComponent: { message: 'The text component at {path} must be {expected}', base: TypeError }
});
