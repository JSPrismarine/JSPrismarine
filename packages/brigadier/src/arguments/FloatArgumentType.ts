import type StringReader from '../StringReader';
import type CommandContext from '../context/CommandContext';
import CommandSyntaxException from '../exceptions/CommandSyntaxException';
import type ArgumentType from './ArgumentType';

const EXAMPLES = ['0', '1.2', '.5', '-1', '-.5', '-1234.56'];

/** @javaSee FloatArgument.MAX */
const FLOAT_MAX = 3.4028234663852886e38;
const FLOAT_MIN = -FLOAT_MAX;

export default class FloatArgumentType implements ArgumentType<number> {
    private minimum: number;
    private maximum: number;

    private constructor(minimum: number, maximum: number) {
        this.minimum = minimum;
        this.maximum = maximum;
    }

    public static float(min: number = FLOAT_MIN, max: number = FLOAT_MAX): FloatArgumentType {
        return new FloatArgumentType(min, max);
    }

    public static getFloat<S>(context: CommandContext<S>, name: string): number {
        return context.getArgument(name, Number);
    }

    public getMinimum(): number {
        return this.minimum;
    }

    public getMaximum(): number {
        return this.maximum;
    }

    public parse(reader: StringReader): number {
        let start = reader.getCursor();
        let result = reader.readFloat();
        // Java reads the value as a float and compares it against the bounds
        // as floats, so a decimal that rounds to the bound is accepted.
        const floatResult = Math.fround(result);
        const floatMin = Math.max(FLOAT_MIN, Math.min(FLOAT_MAX, Math.fround(this.minimum)));
        const floatMax = Math.max(FLOAT_MIN, Math.min(FLOAT_MAX, Math.fround(this.maximum)));
        if (floatResult < floatMin) {
            reader.setCursor(start);
            throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.floatTooLow().createWithContext(
                reader,
                floatResult,
                floatMin
            );
        }

        if (floatResult > floatMax) {
            reader.setCursor(start);
            throw CommandSyntaxException.BUILT_IN_EXCEPTIONS.floatTooHigh().createWithContext(
                reader,
                floatResult,
                floatMax
            );
        }

        return floatResult;
    }

    public equals(o: object): boolean {
        if (this === o) return true;

        if (!(o instanceof FloatArgumentType)) return false;

        return this.maximum == o.maximum && this.minimum == o.minimum;
    }

    public toString(): string {
        if (
            (this.minimum === FLOAT_MIN && this.maximum === FLOAT_MAX) ||
            (this.minimum === -Infinity && this.maximum === Infinity)
        ) {
            return 'float()';
        } else if (this.maximum == Infinity) {
            return 'float(' + this.minimum + ')';
        } else {
            return 'float(' + this.minimum + ', ' + this.maximum + ')';
        }
    }

    public getExamples(): Iterable<string> {
        return EXAMPLES;
    }
}
