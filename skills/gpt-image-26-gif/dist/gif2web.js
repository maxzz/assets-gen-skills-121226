#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { mkdir, readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
// gif2web/h-usage.ts
var USAGE = `gif2web.js - turn a GIF into an animated WebP and, with --mp4, an H.264 MP4,
then print a size report.

Usage: node dist/gif2web.js <in.gif> [out_dir] [options]
  out_dir        where to write <name>.webp and <name>.mp4 (default: next to the GIF)
  --mp4          also write the MP4. Needs ffmpeg; without it, WebP is still
                 written and a message explains MP4 needs ffmpeg installed.
                 Off by default.
  --loops N      how many times the loop plays in the MP4 (default 3; only
                 with --mp4). An MP4 has no loop flag; a page can still loop
                 it with <video loop>.
  --bg COLOR     background for the MP4, which has no alpha (default white;
                 any ffmpeg colour or 0xRRGGBB)
  --quality Q    WebP quality 1-100 (default 80)
  --crf N        H.264 quality for the MP4, lower = better and bigger (default 23)

The WebP comes from the first tool found: ffmpeg with libwebp_anim, gif2webp
(libwebp tools) or ImageMagick 7 (magick) with WebP support. Force one with
GIF2WEB_WEBP=ffmpeg|gif2webp|magick. Needs Node.js 20+.
From this repository: npm install && npm run build.
`;
// gif2web/9-types.ts
var CliError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "CliError";
	}
};
// gif2web/1-options.ts
function positiveInt(label, value) {
	if (!/^[1-9]\d*$/.test(value)) throw new CliError(`${label} must be a whole number above 0`);
	return Number(value);
}
function intInRange(label, value, min, max) {
	if (!/^\d+$/.test(value)) throw new CliError(`${label} must be a whole number from ${min} to ${max}`);
	const parsed = Number(value);
	if (parsed < min || parsed > max) throw new CliError(`${label} must be a whole number from ${min} to ${max}`);
	return parsed;
}
function parseOptions(argv) {
	if (argv.includes("--help") || argv.includes("-h")) {
		console.log(USAGE);
		process.exit(0);
	}
	let values;
	let positionals;
	try {
		const parsed = parseArgs({
			args: argv,
			allowPositionals: true,
			strict: true,
			options: {
				mp4: {
					type: "boolean",
					default: false
				},
				loops: { type: "string" },
				bg: { type: "string" },
				quality: { type: "string" },
				crf: { type: "string" }
			}
		});
		values = parsed.values;
		positionals = parsed.positionals;
	} catch (error) {
		throw new CliError(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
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
		mp4FlagsProvided: values.loops !== void 0 || values.bg !== void 0 || values.crf !== void 0,
		loops: values.loops ? positiveInt("--loops", values.loops) : 3,
		bg: values.bg ?? "white",
		quality: values.quality ? intInRange("--quality", values.quality, 1, 100) : 80,
		crf: values.crf ? intInRange("--crf", values.crf, 0, 51) : 23
	};
}
// gif2web/2-probe.ts
/**
* Probe a GIF for the size report: canvas size from the Logical Screen
* Descriptor, frame count from the image descriptors, and loop duration
* from the Graphic Control Extension delays (stored in 1/100 s). This
* replaces gif2web.sh's ffprobe calls, so a WebP-only run needs an encoder
* but no ffprobe.
*/
function probeGif(data) {
	const fail = (detail) => {
		throw new CliError(`cannot read GIF: ${detail}`);
	};
	if (data.length < 13 || data[0] !== 71 || data[1] !== 73 || data[2] !== 70 || data[3] !== 56 || data[4] !== 55 && data[4] !== 57 || data[5] !== 97) fail("not a GIF file (expected a GIF87a or GIF89a header)");
	const width = (data[6] ?? 0) | (data[7] ?? 0) << 8;
	const height = (data[8] ?? 0) | (data[9] ?? 0) << 8;
	const packed = data[10] ?? 0;
	let offset = 13;
	if (packed & 128) offset += 3 * 2 ** ((packed & 7) + 1);
	const skipSubBlocks = (from) => {
		let cursor = from;
		for (;;) {
			const size = data[cursor] ?? fail("unexpected end of file");
			cursor += 1;
			if (size === 0) return cursor;
			cursor += size;
			if (cursor > data.length) fail("unexpected end of file");
		}
	};
	const delaysMs = [];
	let pendingDelayMs = 0;
	for (;;) {
		const introducer = data[offset] ?? fail("unexpected end of file");
		offset += 1;
		if (introducer === 59) break;
		if (introducer === 33) {
			const label = data[offset] ?? fail("unexpected end of file");
			offset += 1;
			if (label === 249) {
				const blockSize = data[offset] ?? fail("unexpected end of file");
				const delayAt = offset + 2;
				if (blockSize >= 3 && delayAt + 1 < data.length) pendingDelayMs = ((data[delayAt] ?? 0) | (data[delayAt + 1] ?? 0) << 8) * 10;
				offset = skipSubBlocks(offset + 1 + blockSize);
			} else offset = skipSubBlocks(offset);
			continue;
		}
		if (introducer === 44) {
			const imagePacked = data[offset + 8] ?? fail("unexpected end of file");
			offset += 9;
			if (imagePacked & 128) offset += 3 * 2 ** ((imagePacked & 7) + 1);
			offset += 1;
			offset = skipSubBlocks(offset);
			delaysMs.push(pendingDelayMs);
			pendingDelayMs = 0;
			continue;
		}
		fail(`unknown block 0x${introducer.toString(16)} at offset ${offset - 1}`);
	}
	if (delaysMs.length === 0) fail("no frames found");
	return {
		width,
		height,
		frames: delaysMs.length,
		delaysMs,
		durationMs: delaysMs.reduce((sum, delay) => sum + delay, 0)
	};
}
// gif2web/3-tools.ts
/** Run a command, capturing stdout. Null when the command cannot be run. */
function runCapture(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, { windowsHide: true });
		let stdout = "";
		child.stdout?.setEncoding("utf8");
		child.stdout?.on("data", (chunk) => {
			stdout += chunk;
		});
		child.on("error", () => resolve(null));
		child.on("close", () => resolve(stdout));
	});
}
/** Run a command quietly; true only when it exits 0. */
function runQuiet(command, args) {
	return new Promise((resolve) => {
		const child = spawn(command, args, {
			windowsHide: true,
			stdio: [
				"ignore",
				"ignore",
				"ignore"
			]
		});
		child.on("error", () => resolve(false));
		child.on("close", (code) => resolve(code === 0));
	});
}
/** Find an executable on PATH (honouring PATHEXT on Windows), or null. */
function findOnPath(command) {
	const suffixes = /* @__PURE__ */ new Set([""]);
	if (process.platform === "win32") for (const ext of (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";")) {
		if (!ext) continue;
		suffixes.add(ext);
		suffixes.add(ext.toLowerCase());
	}
	for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
		if (!dir) continue;
		for (const suffix of suffixes) {
			const candidate = path.join(dir, `${command}${suffix}`);
			try {
				accessSync(candidate, constants.X_OK);
				return candidate;
			} catch {}
		}
	}
	return null;
}
// gif2web/4-webp.ts
var WEBP_TOOLS = [
	"ffmpeg",
	"gif2webp",
	"magick"
];
/**
* Pick the animated-WebP encoder, mirroring gif2web.sh: GIF2WEB_WEBP forces
* one, otherwise the first found of ffmpeg (with libwebp_anim), gif2webp,
* then magick with WebP support.
*/
async function pickWebpTool() {
	const forced = process.env.GIF2WEB_WEBP;
	if (forced !== void 0 && forced !== "") {
		if (!WEBP_TOOLS.includes(forced)) return null;
		return await toolWorks(forced) ? forced : null;
	}
	for (const tool of WEBP_TOOLS) if (await toolWorks(tool)) return tool;
	return null;
}
async function toolWorks(tool) {
	if (tool === "ffmpeg") {
		const encoders = await runCapture("ffmpeg", ["-hide_banner", "-encoders"]);
		return encoders !== null && /(^|\s)libwebp_anim(\s|$)/m.test(encoders);
	}
	if (tool === "gif2webp") return findOnPath("gif2webp") !== null;
	const formats = await runCapture("magick", ["-list", "format"]);
	return formats !== null && /(^|\s)WEBP(\s|$)/im.test(formats);
}
/** Write the animated WebP with the picked tool; true on success. */
async function convertToWebp(tool, inputPath, outputPath, quality) {
	return runQuiet(tool, tool === "ffmpeg" ? [
		"-y",
		"-v",
		"error",
		"-i",
		inputPath,
		"-c:v",
		"libwebp_anim",
		"-lossless",
		"0",
		"-q:v",
		String(quality),
		"-compression_level",
		"6",
		"-loop",
		"0",
		outputPath
	] : tool === "gif2webp" ? [
		"-quiet",
		"-mixed",
		"-q",
		String(quality),
		"-m",
		"6",
		inputPath,
		"-o",
		outputPath
	] : [
		inputPath,
		"-coalesce",
		"-quality",
		String(quality),
		"-define",
		"webp:method=6",
		"-loop",
		"0",
		outputPath
	]);
}
// gif2web/5-mp4.ts
/** True when an ffmpeg executable is on PATH. */
function hasFfmpeg() {
	return findOnPath("ffmpeg") !== null;
}
/**
* Write the looped H.264 MP4, mirroring gif2web.sh: the loop is built with
* loop + tpad (the last frame is held so the final loop keeps its full
* length), alpha is flattened onto --bg, output is even-sized yuv420p.
*/
async function convertToMp4(request) {
	const evenWidth = Math.floor(request.width / 2) * 2;
	const evenHeight = Math.floor(request.height / 2) * 2;
	const totalSeconds = request.durationMs / 1e3 * request.loops;
	const filter = `[0:v]loop=loop=${request.loops - 1}:size=32767:start=0,tpad=stop_mode=clone:stop_duration=2,format=rgba,crop=${evenWidth}:${evenHeight}:0:0[fg];color=c=${request.bg}:s=${evenWidth}x${evenHeight}:r=50[bg];[bg][fg]overlay=shortest=1:format=auto,format=yuv420p[v]`;
	return runQuiet("ffmpeg", [
		"-y",
		"-v",
		"error",
		"-i",
		request.inputPath,
		"-filter_complex",
		filter,
		"-map",
		"[v]",
		"-t",
		totalSeconds.toFixed(3),
		"-c:v",
		"libx264",
		"-preset",
		"slow",
		"-crf",
		String(request.crf),
		"-movflags",
		"+faststart",
		"-an",
		request.outputPath
	]);
}
// gif2web/6-report.ts
function kb(bytes) {
	return `${Math.round(bytes / 1024)} KB`;
}
function pct(part, whole) {
	return `${whole > 0 ? Math.round(100 * part / whole) : 0}%`;
}
function seconds(ms) {
	return (ms / 1e3).toFixed(2);
}
function printGifLine(inputPath, width, height, frames, durationMs, bytes) {
	console.log(`GIF   ${inputPath}`);
	console.log(`      ${width}x${height}, ${frames} frames, ${seconds(durationMs)} s per loop, ${kb(bytes)}`);
}
function printWebpLine(outputPath, bytes, gifBytes, tool, quality) {
	console.log(`WebP  ${outputPath}  ${kb(bytes)}  (${pct(bytes, gifBytes)} of the GIF, via ${tool}, quality ${quality})`);
}
function printMp4Line(outputPath, bytes, gifBytes, durationMs, loops, crf, bg) {
	console.log(`MP4   ${outputPath}  ${kb(bytes)}  (${pct(bytes, gifBytes)} of the GIF, ${seconds(durationMs * loops)} s = ${loops} loop(s), crf ${crf}, bg ${bg})`);
}
// gif2web/7-pipeline.ts
async function fileSize(file) {
	return (await stat(file)).size;
}
async function convertGif(options) {
	let gifBytes;
	try {
		gifBytes = await fileSize(options.inputPath);
	} catch {
		throw new CliError(`no such file: ${options.inputPath}`);
	}
	const probe = probeGif(await readFile(options.inputPath));
	if (!options.mp4 && options.mp4FlagsProvided) console.error("note: --loops/--bg/--crf only apply with --mp4; ignoring them");
	await mkdir(options.outDir, { recursive: true });
	const name = path.basename(options.inputPath, path.extname(options.inputPath));
	const webpPath = path.join(options.outDir, `${name}.webp`);
	const mp4Path = path.join(options.outDir, `${name}.mp4`);
	let written = 0;
	const webpTool = await pickWebpTool();
	let webpWritten = false;
	if (webpTool === null) console.error("WebP not created: no WebP encoder found (need ffmpeg with libwebp_anim, gif2webp or magick with WebP support; set GIF2WEB_WEBP=ffmpeg|gif2webp|magick to choose)");
	else if (await convertToWebp(webpTool, options.inputPath, webpPath, options.quality)) {
		webpWritten = true;
		written += 1;
	} else console.error(`WebP not created: ${webpTool} failed to convert ${options.inputPath}`);
	let mp4Written = false;
	if (options.mp4) {
		if (!hasFfmpeg()) console.error("MP4 not created: MP4 cannot be created until FFmpeg is installed (install ffmpeg to enable --mp4)");
		else if (await convertToMp4({
			inputPath: options.inputPath,
			outputPath: mp4Path,
			width: probe.width,
			height: probe.height,
			durationMs: probe.durationMs,
			loops: options.loops,
			bg: options.bg,
			crf: options.crf
		})) {
			mp4Written = true;
			written += 1;
		} else console.error(`MP4 not created: ffmpeg failed to convert ${options.inputPath}`);
	}
	printGifLine(options.inputPath, probe.width, probe.height, probe.frames, probe.durationMs, gifBytes);
	if (webpWritten && webpTool !== null) printWebpLine(webpPath, await fileSize(webpPath), gifBytes, webpTool, options.quality);
	if (mp4Written) printMp4Line(mp4Path, await fileSize(mp4Path), gifBytes, probe.durationMs, options.loops, options.crf, options.bg);
	return written > 0 ? 0 : 1;
}
// gif2web.ts
/**
* Turn a GIF into an animated WebP (and, with --mp4, an H.264 MP4), then print
* a size report. TypeScript port of vargHQ/skills gpt-image-gif
* scripts/gif2web.sh (MIT).
*
* Usage: node dist/gif2web.js <in.gif> [out_dir] [options]
*   --mp4          also write an MP4 (needs ffmpeg; off by default)
*   --loops N      MP4 loop count (default 3, only with --mp4)
*   --bg COLOR     MP4 background, alpha flattened onto it (default white)
*   --quality Q    WebP quality 1-100 (default 80)
*   --crf N        MP4 H.264 quality, lower = better and bigger (default 23)
*
* Writes <name>.webp next to the GIF (or in out_dir), plus <name>.mp4 with
* --mp4. No bash needed; probing is done in TypeScript.
*/
try {
	process.exit(await convertGif(parseOptions(process.argv.slice(2))));
} catch (error) {
	if (error instanceof CliError) console.error(error.message);
	else if (error instanceof Error) console.error(error.stack ?? error.message);
	else console.error(String(error));
	process.exit(1);
}
export {};

//# sourceMappingURL=gif2web.js.map