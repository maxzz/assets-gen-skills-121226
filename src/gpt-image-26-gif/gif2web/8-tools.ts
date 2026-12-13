import path from "node:path";
import { accessSync, constants } from "node:fs";
import { spawn } from "node:child_process";

/** Run a command, capturing stdout. Null when the command cannot be run. */
export function runCapture(command: string, args: string[]): Promise<string | null> {
    return new Promise((resolve) => {
        const child = spawn(command, args, { windowsHide: true });

        let stdout = '';
        child.stdout?.setEncoding('utf8');

        child.stdout?.on('data', (chunk: string) => { stdout += chunk; });
        child.on('error', () => resolve(null));
        child.on('close', () => resolve(stdout));
    });
}

//---------------------------------------------------------------------------

/** Run a command quietly; true only when it exits 0. */
export function runQuiet(command: string, args: string[]): Promise<boolean> {
    return new Promise(
        (resolve) => {
            const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
            child.on('error', () => resolve(false));
            child.on('close', (code) => resolve(code === 0));
        }
    );
}

//---------------------------------------------------------------------------

/** Find an executable on PATH (honouring PATHEXT on Windows), or null. */
export function findOnPath(command: string): string | null {
    const suffixes = new Set(['']);

    if (process.platform === 'win32') {
        for (const ext of (process.env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';')) {
            if (!ext) {
                continue;
            }
            suffixes.add(ext);
            suffixes.add(ext.toLowerCase());
        }
    }

    for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
        if (!dir) {
            continue;
        }

        for (const suffix of suffixes) {
            const candidate = path.join(dir, `${command}${suffix}`);
            try {
                accessSync(candidate, constants.X_OK);
                return candidate;
            } catch {
                // keep looking
            }
        }
    }
    
    return null;
}
