import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import gifenc from 'gifenc';
import sharp from 'sharp';

const { GIFEncoder, applyPalette, quantize } = gifenc;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const gif2webJs = path.join(root, 'dist', 'gif2web.js');

function run(args, envExtra = {}) {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [gif2webJs, ...args], {
            cwd: root,
            windowsHide: true,
            env: { ...process.env, ...envExtra },
        });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => {
            stdout += chunk;
        });
        child.stderr.on('data', (chunk) => {
            stderr += chunk;
        });
        child.on('close', (code) => resolve({ code, stdout, stderr }));
    });
}

function toolAvailable(command, args = ['-version']) {
    try {
        return spawnSync(command, args, { windowsHide: true }).status === 0;
    } catch {
        return false;
    }
}

function ffmpegHasWebp() {
    try {
        const result = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { windowsHide: true, encoding: 'utf8' });
        return result.status === 0 && /(^|\s)libwebp_anim(\s|$)/m.test(result.stdout ?? '');
    } catch {
        return false;
    }
}

function hasWebpEncoder() {
    if (ffmpegHasWebp()) return true;
    if (toolAvailable('gif2webp')) return true;
    try {
        const result = spawnSync('magick', ['-list', 'format'], { windowsHide: true, encoding: 'utf8' });
        return result.status === 0 && /(^|\s)WEBP(\s|$)/im.test(result.stdout ?? '');
    } catch {
        return false;
    }
}

function magickDir() {
    const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['magick'], {
        windowsHide: true,
        encoding: 'utf8',
    });
    if (which.status !== 0) return null;
    const first = String(which.stdout ?? '').split(/\r?\n/).find(Boolean);
    return first ? path.dirname(first.trim()) : null;
}

async function exists(file) {
    try {
        await stat(file);
        return true;
    } catch {
        return false;
    }
}

async function writeTestGif(file) {
    const gif = GIFEncoder();
    for (const [index, color] of [
        [255, 0, 0],
        [0, 0, 255],
    ].entries()) {
        const rgba = new Uint8Array(32 * 32 * 4);
        for (let pixel = 0; pixel < rgba.length; pixel += 4) {
            rgba[pixel] = color[0];
            rgba[pixel + 1] = color[1];
            rgba[pixel + 2] = color[2];
            rgba[pixel + 3] = 255;
        }
        const palette = quantize(rgba, 256);
        gif.writeFrame(applyPalette(rgba, palette), 32, 32, {
            palette,
            delay: 200,
            dispose: 2,
            ...(index === 0 ? { repeat: 0 } : {}),
        });
    }
    gif.finish();
    await writeFile(file, gif.bytes());
}

test('prints help and rejects bad arguments', { timeout: 20_000 }, async () => {
    const help = await run(['--help']);
    assert.equal(help.code, 0);
    assert.match(help.stdout, /Usage: node dist\/gif2web\.js/);

    const missing = await run([]);
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /Usage: node dist\/gif2web\.js/);

    const unknown = await run(['in.gif', '--nope']);
    assert.equal(unknown.code, 1);
    assert.match(unknown.stderr, /--nope|unknown/i);

    const absent = await run(['missing-in.gif']);
    assert.equal(absent.code, 1);
    assert.match(absent.stderr, /no such file/);
});

test('writes an animated WebP by default and no MP4', { timeout: 30_000 }, async (t) => {
    if (!hasWebpEncoder()) {
        t.skip('no WebP encoder found (ffmpeg libwebp_anim, gif2webp or magick)');
        return;
    }
    const dir = await mkdtemp(path.join(tmpdir(), 'gif2web-webp-'));
    try {
        const gifPath = path.join(dir, 'in.gif');
        await writeTestGif(gifPath);

        const result = await run([gifPath]);
        assert.equal(result.code, 0, result.stderr);
        assert.match(result.stdout, /32x32, 2 frames, 0\.40 s per loop/);
        assert.match(result.stdout, /via (ffmpeg|gif2webp|magick), quality 80/);

        const webpPath = path.join(dir, 'in.webp');
        assert.equal(await exists(webpPath), true);
        assert.equal(await exists(path.join(dir, 'in.mp4')), false);

        const raw = await sharp(await readFile(webpPath), { animated: true })
            .raw()
            .toBuffer({ resolveWithObject: true });
        assert.equal(raw.info.pages, 2);
        assert.equal(raw.info.width, 32);
        assert.equal(raw.info.pageHeight, 32);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test('warns that MP4-only flags need --mp4 and honours the out_dir positional', { timeout: 30_000 }, async (t) => {
    if (!hasWebpEncoder()) {
        t.skip('no WebP encoder found (ffmpeg libwebp_anim, gif2webp or magick)');
        return;
    }
    const dir = await mkdtemp(path.join(tmpdir(), 'gif2web-out-'));
    try {
        const gifPath = path.join(dir, 'in.gif');
        const outDir = path.join(dir, 'out');
        await writeTestGif(gifPath);

        const result = await run([gifPath, outDir, '--loops', '5', '--quality', '70']);
        assert.equal(result.code, 0, result.stderr);
        assert.match(result.stderr, /only apply with --mp4/);
        assert.match(result.stdout, /quality 70/);
        assert.equal(await exists(path.join(outDir, 'in.webp')), true);
        assert.equal(await exists(path.join(outDir, 'in.mp4')), false);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test('writes an MP4 with --mp4 when ffmpeg is present', { timeout: 60_000 }, async (t) => {
    if (!toolAvailable('ffmpeg')) {
        t.skip('ffmpeg not found');
        return;
    }
    const dir = await mkdtemp(path.join(tmpdir(), 'gif2web-mp4-'));
    try {
        const gifPath = path.join(dir, 'in.gif');
        await writeTestGif(gifPath);

        const result = await run([gifPath, '--mp4', '--loops', '2']);
        assert.equal(result.code, 0, result.stderr);
        assert.match(result.stdout, /MP4 .* = 2 loop\(s\), crf 23/);
        assert.ok((await stat(path.join(dir, 'in.mp4'))).size > 0);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test('soft-fails with clear messages when no conversion tools are available', { timeout: 30_000 }, async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'gif2web-notools-'));
    try {
        const gifPath = path.join(dir, 'in.gif');
        await writeTestGif(gifPath);

        const result = await run([gifPath, '--mp4'], { PATH: '' });
        assert.equal(result.code, 1);
        assert.match(result.stderr, /WebP not created: no WebP encoder found/);
        assert.match(result.stderr, /MP4 cannot be created until FFmpeg is installed/);
        assert.equal(await exists(path.join(dir, 'in.webp')), false);
        assert.equal(await exists(path.join(dir, 'in.mp4')), false);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});

test('still writes the WebP and exits 0 when only ffmpeg is missing', { timeout: 30_000 }, async (t) => {
    const dir = magickDir();
    if (!dir || !toolAvailable('magick')) {
        t.skip('magick not found');
        return;
    }
    const tmp = await mkdtemp(path.join(tmpdir(), 'gif2web-magick-'));
    try {
        const gifPath = path.join(tmp, 'in.gif');
        await writeTestGif(gifPath);

        const result = await run([gifPath, '--mp4'], { PATH: dir });
        assert.equal(result.code, 0, result.stderr);
        assert.match(result.stderr, /MP4 cannot be created until FFmpeg is installed/);
        assert.equal(await exists(path.join(tmp, 'in.webp')), true);
        assert.equal(await exists(path.join(tmp, 'in.mp4')), false);
    } finally {
        await rm(tmp, { recursive: true, force: true });
    }
});
