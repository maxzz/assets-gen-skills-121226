import path from "node:path";
import { parseArgs } from "node:util";

import { USAGE } from "./h-usage";
import { CliError, type Options } from "./9-types";

function positiveInt(label: string, value: string): number {
    if (!/^[1-9]\d*$/.test(value)) {
        throw new CliError(`${label} must be a whole number above 0`);
    }
    return Number(value);
}

function intInRange(label: string, value: string, min: number, max: number): number {
    if (!/^\d+$/.test(value)) {
        throw new CliError(`${label} must be a whole number from ${min} to ${max}`);
    }
    const parsed = Number(value);
    if (parsed < min || parsed > max) {
        throw new CliError(`${label} must be a whole number from ${min} to ${max}`);
    }
    return parsed;
}

export function parseOptions(argv: string[]): Options {
    if (argv.includes('--help') || argv.includes('-h')) {
        console.log(USAGE);
        process.exit(0);
    }

    let values: {
        mp4: boolean | undefined;
        loops?: string;
        bg?: string;
        quality?: string;
        crf?: string;
    };
    let positionals: string[];
    try {
        const parsed = parseArgs({
            args: argv,
            allowPositionals: true,
            strict: true,
            options: {
                mp4: { type: 'boolean', default: false },
                loops: { type: 'string' },
                bg: { type: 'string' },
                quality: { type: 'string' },
                crf: { type: 'string' },
            },
        });
        values = parsed.values;
        positionals = parsed.positionals;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new CliError(`${message}\n\n${USAGE}`);
    }

    const inputArg = positionals[0];
    if (!inputArg) throw new CliError(USAGE);
    const extra = positionals[2];
    if (extra) throw new CliError(`unexpected argument: ${extra}\n\n${USAGE}`);

    const inputPath = path.resolve(inputArg);
    return {
        inputPath,
        outDir: path.resolve(positionals[1] ?? path.dirname(inputPath)),
        mp4: values.mp4 ?? false,
        mp4FlagsProvided:
            values.loops !== undefined || values.bg !== undefined || values.crf !== undefined,
        loops: values.loops ? positiveInt('--loops', values.loops) : 3,
        bg: values.bg ?? 'white',
        quality: values.quality ? intInRange('--quality', values.quality, 1, 100) : 80,
        crf: values.crf ? intInRange('--crf', values.crf, 0, 51) : 23,
    };
}
