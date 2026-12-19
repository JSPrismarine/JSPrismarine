import type ImmutableStringReader from '../ImmutableStringReader';
import LiteralMessage from '../LiteralMessage';
import type Message from '../Message';
import type BuiltInExceptionProvider from './BuiltInExceptionProvider';
import type CommandExceptionType from './CommandExceptionType';
import { BrigadierErrors } from '@jsprismarine/errors/brigadier';

/** Formats a float as Java's shortest decimal that round-trips to the same value. */
const floatText = (value: number): string => {
    const rounded = Math.fround(value);
    if (!Number.isFinite(rounded)) return String(rounded);
    if (rounded === 0) return Object.is(rounded, -0) ? '-0.0' : '0.0';

    const magnitude = Math.abs(rounded);
    const bits = new DataView(new ArrayBuffer(4));
    bits.setFloat32(0, magnitude);
    const floatBits = bits.getUint32(0);
    const exponentBits = (floatBits >>> 23) & 0xff;
    const fractionBits = floatBits & 0x7fffff;
    const significand = BigInt(fractionBits | (exponentBits === 0 ? 0 : 0x800000));
    const binaryExponent = exponentBits === 0 ? -149 : exponentBits - 127 - 23;
    const binaryNumerator = binaryExponent > 0 ? significand << BigInt(binaryExponent) : significand;
    const binaryDenominator = binaryExponent < 0 ? 1n << BigInt(-binaryExponent) : 1n;
    const decimalParts = (text: string) => {
        const [mantissa = '', exponentText = '0'] = text.toLowerCase().split('e');
        const decimalPlaces = mantissa.includes('.') ? mantissa.length - mantissa.indexOf('.') - 1 : 0;
        return {
            coefficient: BigInt(mantissa.replace('.', '')),
            exponent: Number(exponentText) - decimalPlaces
        };
    };
    const powerOfTen = (exponent: number) => 10n ** BigInt(exponent);
    const absolute = (number: bigint) => (number < 0n ? -number : number);

    let selected: ReturnType<typeof decimalParts> | undefined;
    for (let precision = 2; precision <= 9; precision++) {
        const center = decimalParts(magnitude.toPrecision(precision));
        const decimalScale = center.exponent < 0 ? powerOfTen(-center.exponent) : 1n;
        const decimalMultiplier = center.exponent > 0 ? powerOfTen(center.exponent) : 1n;
        let bestCoefficient: bigint | undefined;
        let bestDistance: bigint | undefined;

        for (const coefficient of [center.coefficient - 1n, center.coefficient, center.coefficient + 1n]) {
            const candidate = Number(`${coefficient}e${center.exponent}`);
            if (Math.fround(candidate) !== magnitude) continue;

            const candidateNumerator = coefficient * decimalMultiplier;
            const distance = absolute(candidateNumerator * binaryDenominator - binaryNumerator * decimalScale);
            if (
                bestDistance === undefined ||
                distance < bestDistance ||
                (distance === bestDistance &&
                    bestCoefficient !== undefined &&
                    coefficient % 2n === 0n &&
                    bestCoefficient % 2n !== 0n)
            ) {
                bestCoefficient = coefficient;
                bestDistance = distance;
            }
        }

        if (bestCoefficient !== undefined) selected = { coefficient: bestCoefficient, exponent: center.exponent };
        if (selected !== undefined) break;
    }

    const chosen = selected ?? decimalParts(magnitude.toPrecision(9));
    const digits = chosen.coefficient.toString();
    const decimalExponent = digits.length + chosen.exponent - 1;
    const significantDigits = digits.replace(/0+$/, '');
    const sign = rounded < 0 ? '-' : '';

    if (decimalExponent >= 7 || decimalExponent < -3) {
        const fraction = significantDigits.slice(1) || '0';
        return `${sign}${significantDigits[0]}.${fraction}E${decimalExponent}`;
    }

    const plainDecimalPoint = decimalExponent + 1;
    if (plainDecimalPoint <= 0) {
        return `${sign}0.${'0'.repeat(-plainDecimalPoint)}${significantDigits}`;
    }
    if (plainDecimalPoint >= significantDigits.length) {
        return `${sign}${significantDigits}${'0'.repeat(plainDecimalPoint - significantDigits.length)}.0`;
    }
    return `${sign}${significantDigits.slice(0, plainDecimalPoint)}.${significantDigits.slice(plainDecimalPoint)}`;
};

// CommandSyntaxException, the two exception-type classes and BuiltInExceptions
// live in one module on purpose. Split across files they form an import cycle
// (CommandSyntaxException -> BuiltInExceptions -> SimpleCommandExceptionType ->
// CommandSyntaxException) that ahead-of-time compilation refuses (scriptc
// SC1016) and that bundlers only tolerate with lazy-initialization tricks.
// The old module paths re-export from here, so existing imports keep working.

export class SimpleCommandExceptionType implements CommandExceptionType {
    private message: Message;

    public constructor(message: Message) {
        this.message = message;
    }

    public create(): CommandSyntaxException {
        return new CommandSyntaxException(this, this.message);
    }

    public createWithContext(reader: ImmutableStringReader): CommandSyntaxException {
        return new CommandSyntaxException(this, this.message, reader.getString(), reader.getCursor());
    }

    public toString(): string {
        return this.message.getString();
    }
}

export class DynamicCommandExceptionType implements CommandExceptionType {
    private fn: (...args: any[]) => Message;

    public constructor(fn: (...args: any[]) => Message) {
        this.fn = fn;
    }

    public create(...args: any[]): CommandSyntaxException {
        return new CommandSyntaxException(this, this.fn(...args));
    }

    public createWithContext(reader: ImmutableStringReader, ...args: any[]): CommandSyntaxException {
        return new CommandSyntaxException(this, this.fn(...args), reader.getString(), reader.getCursor());
    }
}

export class BuiltInExceptions implements BuiltInExceptionProvider {
    private static FLOAT_TOO_SMALL = new DynamicCommandExceptionType(
        (found: number, min: number) =>
            new LiteralMessage('Float must not be less than ' + floatText(min) + ', found ' + floatText(found))
    );

    private static FLOAT_TOO_BIG = new DynamicCommandExceptionType(
        (found: number, max: number) =>
            new LiteralMessage('Float must not be more than ' + floatText(max) + ', found ' + floatText(found))
    );

    private static INTEGER_TOO_SMALL = new DynamicCommandExceptionType(
        (found, min) => new LiteralMessage('Integer must not be less than ' + min + ', found ' + found)
    );

    private static INTEGER_TOO_BIG = new DynamicCommandExceptionType(
        (found, max) => new LiteralMessage('Integer must not be more than ' + max + ', found ' + found)
    );

    private static LITERAL_INCORRECT = new DynamicCommandExceptionType(
        (expected) => new LiteralMessage('Expected literal ' + expected)
    );

    private static READER_EXPECTED_START_OF_QUOTE = new SimpleCommandExceptionType(
        new LiteralMessage('Expected quote to start a string')
    );

    private static READER_EXPECTED_END_OF_QUOTE = new SimpleCommandExceptionType(
        new LiteralMessage('Unclosed quoted string')
    );

    private static READER_INVALID_ESCAPE = new DynamicCommandExceptionType(
        (character) => new LiteralMessage("Invalid escape sequence '" + character + "' in quoted string")
    );

    private static READER_INVALID_BOOL = new DynamicCommandExceptionType(
        (value) => new LiteralMessage("Invalid bool, expected true or false but found '" + value + "'")
    );

    private static READER_INVALID_INT = new DynamicCommandExceptionType(
        (value) => new LiteralMessage("Invalid integer '" + value + "'")
    );

    private static READER_EXPECTED_INT = new SimpleCommandExceptionType(new LiteralMessage('Expected integer'));

    private static READER_INVALID_FLOAT = new DynamicCommandExceptionType(
        (value) => new LiteralMessage("Invalid float '" + value + "'")
    );

    private static READER_EXPECTED_FLOAT = new SimpleCommandExceptionType(new LiteralMessage('Expected float'));

    private static READER_EXPECTED_BOOL = new SimpleCommandExceptionType(new LiteralMessage('Expected bool'));

    private static READER_EXPECTED_SYMBOL = new DynamicCommandExceptionType(
        (symbol) => new LiteralMessage("Expected '" + symbol + "'")
    );

    private static DISPATCHER_UNKNOWN_COMMAND = new SimpleCommandExceptionType(new LiteralMessage('Unknown command'));

    private static DISPATCHER_UNKNOWN_ARGUMENT = new SimpleCommandExceptionType(
        new LiteralMessage('Incorrect argument for command')
    );

    private static DISPATCHER_EXPECTED_ARGUMENT_SEPARATOR = new SimpleCommandExceptionType(
        new LiteralMessage('Expected whitespace to end one argument, but found trailing data')
    );

    private static DISPATCHER_PARSE_EXCEPTION = new DynamicCommandExceptionType(
        (message) => new LiteralMessage('Could not parse command: ' + message)
    );

    public floatTooLow(): DynamicCommandExceptionType {
        return BuiltInExceptions.FLOAT_TOO_SMALL;
    }

    public floatTooHigh(): DynamicCommandExceptionType {
        return BuiltInExceptions.FLOAT_TOO_BIG;
    }

    public integerTooLow(): DynamicCommandExceptionType {
        return BuiltInExceptions.INTEGER_TOO_SMALL;
    }

    public integerTooHigh(): DynamicCommandExceptionType {
        return BuiltInExceptions.INTEGER_TOO_BIG;
    }

    public literalIncorrect(): DynamicCommandExceptionType {
        return BuiltInExceptions.LITERAL_INCORRECT;
    }

    public readerExpectedStartOfQuote(): SimpleCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_START_OF_QUOTE;
    }

    public readerExpectedEndOfQuote(): SimpleCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_END_OF_QUOTE;
    }

    public readerInvalidEscape(): DynamicCommandExceptionType {
        return BuiltInExceptions.READER_INVALID_ESCAPE;
    }

    public readerInvalidBool(): DynamicCommandExceptionType {
        return BuiltInExceptions.READER_INVALID_BOOL;
    }

    public readerInvalidInt(): DynamicCommandExceptionType {
        return BuiltInExceptions.READER_INVALID_INT;
    }

    public readerExpectedInt(): SimpleCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_INT;
    }

    public readerInvalidFloat(): DynamicCommandExceptionType {
        return BuiltInExceptions.READER_INVALID_FLOAT;
    }

    public readerExpectedFloat(): SimpleCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_FLOAT;
    }

    public readerExpectedBool(): SimpleCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_BOOL;
    }

    public readerExpectedSymbol(): DynamicCommandExceptionType {
        return BuiltInExceptions.READER_EXPECTED_SYMBOL;
    }

    public dispatcherUnknownCommand(): SimpleCommandExceptionType {
        return BuiltInExceptions.DISPATCHER_UNKNOWN_COMMAND;
    }

    public dispatcherUnknownArgument(): SimpleCommandExceptionType {
        return BuiltInExceptions.DISPATCHER_UNKNOWN_ARGUMENT;
    }

    public dispatcherExpectedArgumentSeparator(): SimpleCommandExceptionType {
        return BuiltInExceptions.DISPATCHER_EXPECTED_ARGUMENT_SEPARATOR;
    }

    public dispatcherParseException(): DynamicCommandExceptionType {
        return BuiltInExceptions.DISPATCHER_PARSE_EXCEPTION;
    }
}

export default class CommandSyntaxException extends BrigadierErrors.CommandSyntax {
    public static CONTEXT_AMOUNT = 10;
    public static BUILT_IN_EXCEPTIONS: BuiltInExceptionProvider = new BuiltInExceptions();

    /** Whether syntax errors include a stack for developer diagnostics. Java disables these by default. */
    public static ENABLE_COMMAND_STACK_TRACES = false;

    private type: CommandExceptionType;
    private __message: Message;
    private input: string | null;
    private cursor: number;

    public constructor(type: CommandExceptionType, message: Message, input: string | null = null, cursor = -1) {
        const rawMessage = message.getString();
        const captureStack = CommandSyntaxException.ENABLE_COMMAND_STACK_TRACES;
        const previousStackTraceLimit = Error.stackTraceLimit;
        // Node exposes stack capture process-wide, so suppress it only while Error builds this instance.
        if (!captureStack) Error.stackTraceLimit = 0;
        try {
            super({ message: rawMessage });
        } finally {
            Error.stackTraceLimit = previousStackTraceLimit;
        }
        if (!captureStack) this.stack = undefined;
        this.type = type;
        this.__message = message;
        this.input = input;
        this.cursor = cursor;

        this.message = this.getMessage();
    }

    public getMessage(): string {
        let message = this.__message.getString();
        let context = this.getContext();
        if (context != null) {
            message += ' at position ' + this.cursor + ': ' + context;
        }
        return message;
    }

    public getRawMessage(): Message {
        return this.__message;
    }

    public getContext() {
        if (this.input == null || this.cursor < 0) {
            return null;
        }

        let builder = '';
        let cursor = Math.min(this.input.length, this.cursor);
        if (cursor > CommandSyntaxException.CONTEXT_AMOUNT) {
            builder += '...';
        }

        builder += this.input.substring(Math.max(0, cursor - CommandSyntaxException.CONTEXT_AMOUNT), cursor);
        builder += '<--[HERE]';
        return builder;
    }

    public getType(): CommandExceptionType {
        return this.type;
    }

    public getInput() {
        return this.input;
    }

    public getCursor(): number {
        return this.cursor;
    }

    public toString(): string {
        return this.message;
    }
}
