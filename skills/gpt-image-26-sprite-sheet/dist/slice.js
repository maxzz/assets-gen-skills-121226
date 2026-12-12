#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { access, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
// slice/9-types.ts
var CliError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "CliError";
	}
};
// slice/8-colors.ts
var NAMED_COLORS = {
	white: [
		255,
		255,
		255
	],
	black: [
		0,
		0,
		0
	],
	red: [
		255,
		0,
		0
	],
	green: [
		0,
		128,
		0
	],
	lime: [
		0,
		255,
		0
	],
	blue: [
		0,
		0,
		255
	],
	yellow: [
		255,
		255,
		0
	],
	cyan: [
		0,
		255,
		255
	],
	aqua: [
		0,
		255,
		255
	],
	magenta: [
		255,
		0,
		255
	],
	fuchsia: [
		255,
		0,
		255
	],
	gray: [
		128,
		128,
		128
	],
	grey: [
		128,
		128,
		128
	],
	orange: [
		255,
		165,
		0
	],
	purple: [
		128,
		0,
		128
	],
	silver: [
		192,
		192,
		192
	],
	maroon: [
		128,
		0,
		0
	],
	navy: [
		0,
		0,
		128
	],
	teal: [
		0,
		128,
		128
	],
	olive: [
		128,
		128,
		0
	]
};
function parseColor(input) {
	const text = input.trim().toLowerCase();
	const named = NAMED_COLORS[text];
	if (named) return named;
	const hex = text.startsWith("#") ? text.slice(1) : text;
	if (/^[0-9a-f]{3}$/.test(hex)) {
		const r = hex[0] ?? "0";
		const g = hex[1] ?? "0";
		const b = hex[2] ?? "0";
		return [
			Number.parseInt(r + r, 16),
			Number.parseInt(g + g, 16),
			Number.parseInt(b + b, 16)
		];
	}
	if (/^[0-9a-f]{6}$/.test(hex)) return [
		Number.parseInt(hex.slice(0, 2), 16),
		Number.parseInt(hex.slice(2, 4), 16),
		Number.parseInt(hex.slice(4, 6), 16)
	];
	const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(text);
	if (rgb) {
		const channels = [
			Number(rgb[1]),
			Number(rgb[2]),
			Number(rgb[3])
		];
		if (channels.every((channel) => channel <= 255)) return [
			channels[0] ?? 0,
			channels[1] ?? 0,
			channels[2] ?? 0
		];
	}
	throw new CliError(`unknown --key colour: ${input} (use a name such as white, or #rrggbb)`);
}
// slice/h-usage.ts
var USAGE = `slice.js - cut a sprite sheet into equal frames, then write a looping GIF, a clean atlas PNG
and a JSON atlas (TexturePacker "JSON Hash", which Phaser's load.atlas reads).

Usage: node dist/slice.js <sheet.png> <cols> <rows> [options]
  --fps N        playback speed for the GIF and the JSON meta (default 12)
  --frames N     use only the first N cells, in reading order (default cols x rows)
  --key COLOR    make this background colour transparent, e.g. white or "#ffffff" (default: keep it)
  --fuzz P       colour tolerance for --key and --align, in percent (default 8)
  --align        move every frame so the feet sit on one ground line (the median bottom edge)
  --center       with --align, also centre every frame on the median horizontal centre
  --name NAME    frame and file prefix (default: the sheet's file name)
  --out DIR      output folder (default: <sheet folder>/<name>_sprites)

Writes DIR/frames/NAME_00.png..., DIR/NAME.gif, DIR/NAME_atlas.png, DIR/NAME.json.
A multi-page GIF is laid out as one horizontal strip before it is sliced.
Needs Node.js 20+. From this repository: npm install && npm run build.
`;
// slice/1-options.ts
function positiveInt(label, value) {
	if (!/^[1-9]\d*$/.test(value)) throw new CliError(`${label} must be a whole number above 0`);
	return Number(value);
}
function parseFuzz(value) {
	if (!/^\d+(\.\d+)?$/.test(value)) throw new CliError("--fuzz must be a number from 0 to 100");
	const fuzz = Number(value);
	if (fuzz > 100) throw new CliError("--fuzz must be a number from 0 to 100");
	return fuzz;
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
				fps: { type: "string" },
				frames: { type: "string" },
				key: { type: "string" },
				fuzz: {
					type: "string",
					default: "8"
				},
				align: {
					type: "boolean",
					default: false
				},
				center: {
					type: "boolean",
					default: false
				},
				name: { type: "string" },
				out: { type: "string" }
			}
		});
		values = parsed.values;
		positionals = parsed.positionals;
	} catch (error) {
		throw new CliError(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
	}
	const sheetArg = positionals[0];
	const colsArg = positionals[1];
	const rowsArg = positionals[2];
	if (!sheetArg || !colsArg || !rowsArg) throw new CliError(USAGE);
	const extra = positionals[3];
	if (extra) throw new CliError(`unexpected argument: ${extra}\n\n${USAGE}`);
	const cols = positiveInt("cols", colsArg);
	const rows = positiveInt("rows", rowsArg);
	const fps = positiveInt("--fps", values.fps ?? "12");
	const fuzz = parseFuzz(values.fuzz);
	const total = cols * rows;
	const frameCount = values.frames ? positiveInt("--frames", values.frames) : total;
	if (frameCount > total) throw new CliError(`--frames must be 1..${total}`);
	const sheetPath = path.resolve(sheetArg);
	const name = (values.name ?? path.basename(sheetPath, path.extname(sheetPath))).trim();
	if (!name || /[\\/]|\.\.|[\u0000-\u001f]/.test(name)) throw new CliError("--name must be a file prefix, not a path");
	return {
		sheetPath,
		cols,
		rows,
		fps,
		frameCount,
		...values.key ? { key: parseColor(values.key) } : {},
		fuzz,
		align: values.align,
		center: values.center,
		name,
		outDir: path.resolve(values.out ?? path.join(path.dirname(sheetPath), `${name}_sprites`))
	};
}
// slice/3-raster.ts
async function loadRaster(file) {
	try {
		await access(file);
	} catch {
		throw new CliError(`no such file: ${file}`);
	}
	const { data, info } = await sharp(file, {
		animated: true,
		pages: -1,
		limitInputPixels: false
	}).toColorspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
	const pages = info.pages ?? 1;
	const pageWidth = info.width;
	const pageHeight = info.pageHeight && info.pageHeight > 0 ? info.pageHeight : info.height;
	if (pages <= 1) return {
		rgba: new Uint8Array(data),
		width: pageWidth,
		height: info.height
	};
	if (pageWidth * pageHeight * pages * 4 !== data.length) throw new CliError(`could not read ${pages} pages from ${file} (got ${info.width}x${info.height}, ${data.length} bytes)`);
	const stripWidth = pageWidth * pages;
	const strip = new Uint8Array(stripWidth * pageHeight * 4);
	for (let page = 0; page < pages; page += 1) for (let y = 0; y < pageHeight; y += 1) {
		const src = (page * pageHeight + y) * pageWidth * 4;
		const dst = (y * stripWidth + page * pageWidth) * 4;
		strip.set(data.subarray(src, src + pageWidth * 4), dst);
	}
	return {
		rgba: strip,
		width: stripWidth,
		height: pageHeight,
		pageNote: `pages   ${pages} laid out left to right as a ${stripWidth}x${pageHeight} strip`
	};
}
function pixelAt(rgba, width, x, y) {
	const index = (y * width + x) * 4;
	return [
		rgba[index] ?? 0,
		rgba[index + 1] ?? 0,
		rgba[index + 2] ?? 0,
		rgba[index + 3] ?? 0
	];
}
function crop(src, sourceWidth, x, y, width, height) {
	const dst = new Uint8Array(width * height * 4);
	for (let row = 0; row < height; row += 1) {
		const srcStart = ((y + row) * sourceWidth + x) * 4;
		dst.set(src.subarray(srcStart, srcStart + width * 4), row * width * 4);
	}
	return dst;
}
async function writePng(file, rgba, width, height) {
	await sharp(Buffer.from(rgba), { raw: {
		width,
		height,
		channels: 4
	} }).png().toFile(file);
}
// slice/4-align-fnames.ts
function alignFrames(frames, width, height, fill, center, backgroundOf) {
	const bottoms = [];
	const centers = [];
	const boxes = frames.map((frame) => {
		const box = contentBox(width, height, (index) => backgroundOf(index, frame));
		if (!box) {
			bottoms.push(height);
			centers.push(Math.floor(width / 2));
			return;
		}
		bottoms.push(box.y + box.h);
		centers.push(box.x + Math.floor(box.w / 2));
		return box;
	});
	const ground = median(bottoms);
	const midX = median(centers);
	frames.forEach((frame, index) => {
		if (!boxes[index]) return;
		const dy = ground - (bottoms[index] ?? ground);
		const dx = center ? midX - (centers[index] ?? midX) : 0;
		if (dx === 0 && dy === 0) return;
		frames[index] = compositeShift(frame, width, height, dx, dy, fill);
		console.log(`frame ${index} moved by x ${dx}, y ${dy}`);
	});
	console.log(`ground line at y=${ground} of each ${width}x${height} cell`);
}
function contentBox(width, height, isBackground) {
	let minX = width;
	let minY = height;
	let maxX = -1;
	let maxY = -1;
	for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
		if (isBackground((y * width + x) * 4)) continue;
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	}
	if (maxX < 0) return;
	return {
		x: minX,
		y: minY,
		w: maxX - minX + 1,
		h: maxY - minY + 1
	};
}
/** Lower median, matching `sort -n | awk '{ a[NR]=$1 } END { print a[int((NR+1)/2)] }'`. */
function median(values) {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor((sorted.length + 1) / 2) - 1] ?? 0;
}
function compositeShift(src, width, height, dx, dy, background) {
	const dst = new Uint8Array(width * height * 4);
	for (let pixel = 0; pixel < width * height; pixel += 1) {
		const offset = pixel * 4;
		dst[offset] = background[0];
		dst[offset + 1] = background[1];
		dst[offset + 2] = background[2];
		dst[offset + 3] = background[3];
	}
	for (let y = 0; y < height; y += 1) {
		const nextY = y + dy;
		if (nextY < 0 || nextY >= height) continue;
		for (let x = 0; x < width; x += 1) {
			const nextX = x + dx;
			if (nextX < 0 || nextX >= width) continue;
			const srcOffset = (y * width + x) * 4;
			const dstOffset = (nextY * width + nextX) * 4;
			dst[dstOffset] = src[srcOffset] ?? 0;
			dst[dstOffset + 1] = src[srcOffset + 1] ?? 0;
			dst[dstOffset + 2] = src[srcOffset + 2] ?? 0;
			dst[dstOffset + 3] = src[srcOffset + 3] ?? 0;
		}
	}
	return dst;
}
// slice/5-atlas.ts
function buildAtlas(frames, cols, rows, cellWidth, cellHeight, fill) {
	const atlasWidth = cols * cellWidth;
	const atlasHeight = rows * cellHeight;
	const atlas = new Uint8Array(atlasWidth * atlasHeight * 4);
	for (let pixel = 0; pixel < atlasWidth * atlasHeight; pixel += 1) {
		const offset = pixel * 4;
		atlas[offset] = fill[0];
		atlas[offset + 1] = fill[1];
		atlas[offset + 2] = fill[2];
		atlas[offset + 3] = fill[3];
	}
	frames.forEach((frame, index) => {
		const col = index % cols;
		const row = Math.floor(index / cols);
		const originX = col * cellWidth;
		const originY = row * cellHeight;
		for (let y = 0; y < cellHeight; y += 1) {
			const srcStart = y * cellWidth * 4;
			const dstStart = ((originY + y) * atlasWidth + originX) * 4;
			atlas.set(frame.subarray(srcStart, srcStart + cellWidth * 4), dstStart);
		}
	});
	return atlas;
}
function atlasJson(name, frameCount, cols, rows, cellWidth, cellHeight, atlasWidth, atlasHeight, fps, durationMs) {
	const frames = {};
	const order = [];
	for (let index = 0; index < frameCount; index += 1) {
		const id = frameFileName(name, index);
		order.push(id);
		frames[id] = {
			frame: {
				x: index % cols * cellWidth,
				y: Math.floor(index / cols) * cellHeight,
				w: cellWidth,
				h: cellHeight
			},
			rotated: false,
			trimmed: false,
			spriteSourceSize: {
				x: 0,
				y: 0,
				w: cellWidth,
				h: cellHeight
			},
			sourceSize: {
				w: cellWidth,
				h: cellHeight
			},
			duration: durationMs
		};
	}
	return `${JSON.stringify({
		frames,
		animations: { [name]: order },
		meta: {
			app: "gpt-image-26-sprite-sheet src/gpt-image-26-sprite-sheet/slice.ts",
			version: "1.0",
			image: `${name}_atlas.png`,
			format: "RGBA8888",
			size: {
				w: atlasWidth,
				h: atlasHeight
			},
			scale: "1",
			grid: {
				cols,
				rows,
				cellWidth,
				cellHeight
			},
			frameRate: fps
		}
	}, null, 2)}\n`;
}
function frameFileName(name, index) {
	return `${name}_${index.toString().padStart(2, "0")}`;
}
// ../../node_modules/gifenc/dist/gifenc.esm.js
var X = {
	signature: "GIF",
	version: "89a",
	trailer: 59,
	extensionIntroducer: 33,
	applicationExtensionLabel: 255,
	graphicControlExtensionLabel: 249,
	imageSeparator: 44,
	signatureSize: 3,
	versionSize: 3,
	globalColorTableFlagMask: 128,
	colorResolutionMask: 112,
	sortFlagMask: 8,
	globalColorTableSizeMask: 7,
	applicationIdentifierSize: 8,
	applicationAuthCodeSize: 3,
	disposalMethodMask: 28,
	userInputFlagMask: 2,
	transparentColorFlagMask: 1,
	localColorTableFlagMask: 128,
	interlaceFlagMask: 64,
	idSortFlagMask: 32,
	localColorTableSizeMask: 7
};
function F(t = 256) {
	let e = 0, s = new Uint8Array(t);
	return {
		get buffer() {
			return s.buffer;
		},
		reset() {
			e = 0;
		},
		bytesView() {
			return s.subarray(0, e);
		},
		bytes() {
			return s.slice(0, e);
		},
		writeByte(r) {
			n(e + 1), s[e] = r, e++;
		},
		writeBytes(r, o = 0, i = r.length) {
			n(e + i);
			for (let c = 0; c < i; c++) s[e++] = r[c + o];
		},
		writeBytesView(r, o = 0, i = r.byteLength) {
			n(e + i), s.set(r.subarray(o, o + i), e), e += i;
		}
	};
	function n(r) {
		var o = s.length;
		if (o >= r) return;
		r = Math.max(r, o * (o < 1048576 ? 2 : 1.125) >>> 0), o != 0 && (r = Math.max(r, 256));
		let c = s;
		s = new Uint8Array(r), e > 0 && s.set(c.subarray(0, e), 0);
	}
}
var O = 12;
var J = 5003;
var lt = [
	0,
	1,
	3,
	7,
	15,
	31,
	63,
	127,
	255,
	511,
	1023,
	2047,
	4095,
	8191,
	16383,
	32767,
	65535
];
function at(t, e, s, n, r = F(512), o = /* @__PURE__ */ new Uint8Array(256), i = new Int32Array(J), c = new Int32Array(J)) {
	let x = i.length, a = Math.max(2, n);
	o.fill(0), c.fill(0), i.fill(-1);
	let l = 0, f = 0, g = a + 1, h = g, b = !1, w = h, _ = (1 << w) - 1, u = 1 << g - 1, k = u + 1, B = u + 2, p = 0, A = s[0], z = 0;
	for (let y = x; y < 65536; y *= 2) ++z;
	z = 8 - z, r.writeByte(a), I(u);
	let d = s.length;
	for (let y = 1; y < d; y++) t: {
		let m = s[y], v = (m << O) + A, M = m << z ^ A;
		if (i[M] === v) {
			A = c[M];
			break t;
		}
		let V = M === 0 ? 1 : x - M;
		for (; i[M] >= 0;) if (M -= V, M < 0 && (M += x), i[M] === v) {
			A = c[M];
			break t;
		}
		I(A), A = m, B < 1 << O ? (c[M] = B++, i[M] = v) : (i.fill(-1), B = u + 2, b = !0, I(u));
	}
	return I(A), I(k), r.writeByte(0), r.bytesView();
	function I(y) {
		for (l &= lt[f], f > 0 ? l |= y << f : l = y, f += w; f >= 8;) o[p++] = l & 255, p >= 254 && (r.writeByte(p), r.writeBytesView(o, 0, p), p = 0), l >>= 8, f -= 8;
		if ((B > _ || b) && (b ? (w = h, _ = (1 << w) - 1, b = !1) : (++w, _ = w === O ? 1 << w : (1 << w) - 1)), y == k) {
			for (; f > 0;) o[p++] = l & 255, p >= 254 && (r.writeByte(p), r.writeBytesView(o, 0, p), p = 0), l >>= 8, f -= 8;
			p > 0 && (r.writeByte(p), r.writeBytesView(o, 0, p), p = 0);
		}
	}
}
var $ = at;
function D(t, e, s) {
	return t << 8 & 63488 | e << 2 & 992 | s >> 3;
}
function G(t, e, s, n) {
	return t >> 4 | e & 240 | (s & 240) << 4 | (n & 240) << 8;
}
function j(t, e, s) {
	return t >> 4 << 8 | e & 240 | s >> 4;
}
function R(t, e, s) {
	return t < e ? e : t > s ? s : t;
}
function T(t) {
	return t * t;
}
function tt(t, e, s) {
	var n = 0, r = 1e100;
	let o = t[e], i = o.cnt, c = o.ac, x = o.rc, a = o.gc, l = o.bc;
	for (var f = o.fw; f != 0; f = t[f].fw) {
		let h = t[f], b = h.cnt, w = i * b / (i + b);
		if (!(w >= r)) {
			var g = 0;
			s && (g += w * T(h.ac - c), g >= r) || (g += w * T(h.rc - x), !(g >= r) && (g += w * T(h.gc - a), !(g >= r) && (g += w * T(h.bc - l), !(g >= r) && (r = g, n = f))));
		}
	}
	o.err = r, o.nn = n;
}
function Q() {
	return {
		ac: 0,
		rc: 0,
		gc: 0,
		bc: 0,
		cnt: 0,
		nn: 0,
		fw: 0,
		bk: 0,
		tm: 0,
		mtm: 0,
		err: 0
	};
}
function ut(t, e) {
	let n = new Array(e === "rgb444" ? 4096 : 65536), r = t.length;
	if (e === "rgba4444") for (let o = 0; o < r; ++o) {
		let i = t[o], c = i >> 24 & 255, x = i >> 16 & 255, a = i >> 8 & 255, l = i & 255, f = G(l, a, x, c), g = f in n ? n[f] : n[f] = Q();
		g.rc += l, g.gc += a, g.bc += x, g.ac += c, g.cnt++;
	}
	else if (e === "rgb444") for (let o = 0; o < r; ++o) {
		let i = t[o], c = i >> 16 & 255, x = i >> 8 & 255, a = i & 255, l = j(a, x, c), f = l in n ? n[l] : n[l] = Q();
		f.rc += a, f.gc += x, f.bc += c, f.cnt++;
	}
	else for (let o = 0; o < r; ++o) {
		let i = t[o], c = i >> 16 & 255, x = i >> 8 & 255, a = i & 255, l = D(a, x, c), f = l in n ? n[l] : n[l] = Q();
		f.rc += a, f.gc += x, f.bc += c, f.cnt++;
	}
	return n;
}
function H(t, e, s = {}) {
	let { format: n = "rgb565", clearAlpha: r = !0, clearAlphaColor: o = 0, clearAlphaThreshold: i = 0, oneBitAlpha: c = !1 } = s;
	if (!t || !t.buffer) throw new Error("quantize() expected RGBA Uint8Array data");
	if (!(t instanceof Uint8Array) && !(t instanceof Uint8ClampedArray)) throw new Error("quantize() expected RGBA Uint8Array data");
	let x = new Uint32Array(t.buffer), a = s.useSqrt !== !1, l = n === "rgba4444", f = ut(x, n), g = f.length, h = g - 1, b = new Uint32Array(g + 1);
	for (var w = 0, u = 0; u < g; ++u) {
		let C = f[u];
		if (C != null) {
			var _ = 1 / C.cnt;
			l && (C.ac *= _), C.rc *= _, C.gc *= _, C.bc *= _, f[w++] = C;
		}
	}
	T(e) / w < .022 && (a = !1);
	for (var u = 0; u < w - 1; ++u) f[u].fw = u + 1, f[u + 1].bk = u, a && (f[u].cnt = Math.sqrt(f[u].cnt));
	a && (f[u].cnt = Math.sqrt(f[u].cnt));
	var k, B, p;
	for (u = 0; u < w; ++u) {
		tt(f, u, !1);
		var A = f[u].err;
		for (B = ++b[0]; B > 1 && (p = B >> 1, !(f[k = b[p]].err <= A)); B = p) b[B] = k;
		b[B] = u;
	}
	var z = w - e;
	for (u = 0; u < z;) {
		for (var d;;) {
			var I = b[1];
			if (d = f[I], d.tm >= d.mtm && f[d.nn].mtm <= d.tm) break;
			d.mtm == h ? I = b[1] = b[b[0]--] : (tt(f, I, !1), d.tm = u);
			var A = f[I].err;
			for (B = 1; (p = B + B) <= b[0] && (p < b[0] && f[b[p]].err > f[b[p + 1]].err && p++, !(A <= f[k = b[p]].err)); B = p) b[B] = k;
			b[B] = I;
		}
		var y = f[d.nn], m = d.cnt, v = y.cnt, _ = 1 / (m + v);
		l && (d.ac = _ * (m * d.ac + v * y.ac)), d.rc = _ * (m * d.rc + v * y.rc), d.gc = _ * (m * d.gc + v * y.gc), d.bc = _ * (m * d.bc + v * y.bc), d.cnt += y.cnt, d.mtm = ++u, f[y.bk].fw = y.fw, f[y.fw].bk = y.bk, y.mtm = h;
	}
	let M = [];
	var V = 0;
	for (u = 0;; ++V) {
		let L = R(Math.round(f[u].rc), 0, 255), C = R(Math.round(f[u].gc), 0, 255), Y = R(Math.round(f[u].bc), 0, 255), E = 255;
		if (l) {
			if (E = R(Math.round(f[u].ac), 0, 255), c) E = E <= (typeof c == "number" ? c : 127) ? 0 : 255;
			r && E <= i && (L = C = Y = o, E = 0);
		}
		let K = l ? [
			L,
			C,
			Y,
			E
		] : [
			L,
			C,
			Y
		];
		if (xt(M, K) || M.push(K), (u = f[u].fw) == 0) break;
	}
	return M;
}
function xt(t, e) {
	for (let s = 0; s < t.length; s++) {
		let n = t[s], r = n[0] === e[0] && n[1] === e[1] && n[2] === e[2], o = n.length >= 4 && e.length >= 4 ? n[3] === e[3] : !0;
		if (r && o) return !0;
	}
	return !1;
}
function nt(t, e, s = "rgb565") {
	if (!t || !t.buffer) throw new Error("quantize() expected RGBA Uint8Array data");
	if (!(t instanceof Uint8Array) && !(t instanceof Uint8ClampedArray)) throw new Error("quantize() expected RGBA Uint8Array data");
	if (e.length > 256) throw new Error("applyPalette() only works with 256 colors or less");
	let n = new Uint32Array(t.buffer), r = n.length, o = s === "rgb444" ? 4096 : 65536, i = new Uint8Array(r), c = new Array(o);
	if (s === "rgba4444") for (let a = 0; a < r; a++) {
		let l = n[a], f = l >> 24 & 255, g = l >> 16 & 255, h = l >> 8 & 255, b = l & 255, w = G(b, h, g, f), _ = w in c ? c[w] : c[w] = gt(b, h, g, f, e);
		i[a] = _;
	}
	else {
		let a = s === "rgb444" ? j : D;
		for (let l = 0; l < r; l++) {
			let f = n[l], g = f >> 16 & 255, h = f >> 8 & 255, b = f & 255, w = a(b, h, g), _ = w in c ? c[w] : c[w] = bt(b, h, g, e);
			i[l] = _;
		}
	}
	return i;
}
function gt(t, e, s, n, r) {
	let o = 0, i = 1e100;
	for (let c = 0; c < r.length; c++) {
		let x = r[c], l = q(x[3] - n);
		if (l > i) continue;
		let f = x[0];
		if (l += q(f - t), l > i) continue;
		let g = x[1];
		if (l += q(g - e), l > i) continue;
		let h = x[2];
		l += q(h - s), !(l > i) && (i = l, o = c);
	}
	return o;
}
function bt(t, e, s, n) {
	let r = 0, o = 1e100;
	for (let i = 0; i < n.length; i++) {
		let c = n[i], a = q(c[0] - t);
		if (a > o) continue;
		let l = c[1];
		if (a += q(l - e), a > o) continue;
		let f = c[2];
		a += q(f - s), !(a > o) && (o = a, r = i);
	}
	return r;
}
function q(t) {
	return t * t;
}
function ct(t = {}) {
	let { initialCapacity: e = 4096, auto: s = !0 } = t, n = F(e), r = 5003, o = /* @__PURE__ */ new Uint8Array(256), i = new Int32Array(r), c = new Int32Array(r), x = !1;
	return {
		reset() {
			n.reset(), x = !1;
		},
		finish() {
			n.writeByte(X.trailer);
		},
		bytes() {
			return n.bytes();
		},
		bytesView() {
			return n.bytesView();
		},
		get buffer() {
			return n.buffer;
		},
		get stream() {
			return n;
		},
		writeHeader: a,
		writeFrame(l, f, g, h = {}) {
			let { transparent: b = !1, transparentIndex: w = 0, delay: _ = 0, palette: u = null, repeat: k = 0, colorDepth: B = 8, dispose: p = -1 } = h, A = !1;
			if (s ? x || (A = !0, a(), x = !0) : A = Boolean(h.first), f = Math.max(0, Math.floor(f)), g = Math.max(0, Math.floor(g)), A) {
				if (!u) throw new Error("First frame must include a { palette } option");
				pt(n, f, g, u, B), it(n, u), k >= 0 && dt(n, k);
			}
			let z = Math.round(_ / 10);
			wt(n, p, z, b, w);
			let d = Boolean(u) && !A;
			ht(n, f, g, d ? u : null), d && it(n, u), yt(n, l, f, g, B, o, i, c);
		}
	};
	function a() {
		ft(n, "GIF89a");
	}
}
function wt(t, e, s, n, r) {
	t.writeByte(33), t.writeByte(249), t.writeByte(4), r < 0 && (r = 0, n = !1);
	var o, i;
	n ? (o = 1, i = 2) : (o = 0, i = 0), e >= 0 && (i = e & 7), i <<= 2;
	t.writeByte(i | 0 | o), S(t, s), t.writeByte(r || 0), t.writeByte(0);
}
function pt(t, e, s, n, r = 8) {
	let c = Z(n.length) - 1, x = r - 1 << 4 | 128 | c;
	S(t, e), S(t, s), t.writeBytes([
		x,
		0,
		0
	]);
}
function dt(t, e) {
	t.writeByte(33), t.writeByte(255), t.writeByte(11), ft(t, "NETSCAPE2.0"), t.writeByte(3), t.writeByte(1), S(t, e), t.writeByte(0);
}
function it(t, e) {
	let s = 1 << Z(e.length);
	for (let n = 0; n < s; n++) {
		let r = [
			0,
			0,
			0
		];
		n < e.length && (r = e[n]), t.writeByte(r[0]), t.writeByte(r[1]), t.writeByte(r[2]);
	}
}
function ht(t, e, s, n) {
	if (t.writeByte(44), S(t, 0), S(t, 0), S(t, e), S(t, s), n) {
		let i = Z(n.length) - 1;
		t.writeByte(128 | i);
	} else t.writeByte(0);
}
function yt(t, e, s, n, r = 8, o, i, c) {
	$(s, n, e, r, t, o, i, c);
}
function S(t, e) {
	t.writeByte(e & 255), t.writeByte(e >> 8 & 255);
}
function ft(t, e) {
	for (var s = 0; s < e.length; s++) t.writeByte(e.charCodeAt(s));
}
function Z(t) {
	return Math.max(Math.ceil(Math.log2(t)), 1);
}
// slice/6-gif.ts
function writeGif(frames, width, height, delayMs) {
	const transparent = hasTransparency(frames);
	const format = transparent ? "rgba4444" : "rgb565";
	const packed = new Uint8Array(frames.reduce((sum, frame) => sum + frame.length, 0));
	let offset = 0;
	for (const frame of frames) {
		packed.set(frame, offset);
		offset += frame.length;
	}
	const palette = transparent ? H(packed, 256, {
		format: "rgba4444",
		oneBitAlpha: 127,
		clearAlpha: true,
		clearAlphaThreshold: 127
	}) : H(packed, 256, { format: "rgb565" });
	const transparentSlots = /* @__PURE__ */ new Set();
	if (transparent) {
		palette.forEach((color, slot) => {
			if (color.length >= 4 && color[3] === 0) transparentSlots.add(slot);
		});
		if (transparentSlots.size === 0) {
			if (palette.length < 256) {
				transparentSlots.add(palette.length);
				palette.push([
					0,
					0,
					0,
					0
				]);
			} else {
				palette[0] = [
					0,
					0,
					0,
					0
				];
				transparentSlots.add(0);
			}
		}
	}
	const transparentIndex = transparent ? Math.min(...transparentSlots) : 0;
	const rgbPalette = palette.map((color) => [
		color[0] ?? 0,
		color[1] ?? 0,
		color[2] ?? 0
	]);
	const gif = ct();
	frames.forEach((frame, frameIndex) => {
		const index = nt(frame, palette, format);
		if (transparent) {
			for (let pixel = 0, byte = 0; pixel < index.length; pixel += 1, byte += 4) if ((frame[byte + 3] ?? 255) < 128 || transparentSlots.has(index[pixel] ?? -1)) index[pixel] = transparentIndex;
		}
		gif.writeFrame(index, width, height, {
			palette: rgbPalette,
			delay: delayMs,
			dispose: transparent ? 2 : 1,
			...transparent ? {
				transparent: true,
				transparentIndex
			} : {},
			...frameIndex === 0 ? { repeat: 0 } : {}
		});
	});
	gif.finish();
	return gif.bytes();
}
function hasTransparency(frames) {
	return frames.some((frame) => {
		for (let index = 3; index < frame.length; index += 4) if ((frame[index] ?? 255) < 128) return true;
		return false;
	});
}
/** GIF delay in 1/100 s, matching slice.sh: int(100/fps + 0.5), minimum 2. */
function gifDelayCentiseconds(fps) {
	return Math.max(2, Math.floor(100 / fps + .5));
}
// slice/7-color-key.ts
/**
* ImageMagick `-fuzz P%` in RGB: the normalised mean of squared channel deltas
* is compared with (P/100)^2. Equal colours are inside the tolerance.
*/
function withinFuzz(r, g, b, keyR, keyG, keyB, fuzzPercent) {
	if (fuzzPercent >= 100) return true;
	const dr = r - keyR;
	const dg = g - keyG;
	const db = b - keyB;
	if (fuzzPercent <= 0) return dr === 0 && dg === 0 && db === 0;
	const distance = (dr * dr + dg * dg + db * db) / 195075;
	const fuzz = fuzzPercent / 100;
	return distance <= fuzz * fuzz;
}
function keyColor(rgba, key, fuzz) {
	for (let index = 0; index < rgba.length; index += 4) {
		if ((rgba[index + 3] ?? 0) === 0) continue;
		if (withinFuzz(rgba[index] ?? 0, rgba[index + 1] ?? 0, rgba[index + 2] ?? 0, key[0], key[1], key[2], fuzz)) rgba[index + 3] = 0;
	}
}
// slice/2-pipeline.ts
async function sliceSheet(options) {
	const sheet = await loadRaster(options.sheetPath);
	if (sheet.pageNote) console.log(sheet.pageNote);
	const cellWidth = Math.floor(sheet.width / options.cols);
	const cellHeight = Math.floor(sheet.height / options.rows);
	if (cellWidth < 1 || cellHeight < 1) throw new CliError(`image ${sheet.width}x${sheet.height} is smaller than a ${options.cols}x${options.rows} grid`);
	if (sheet.width % options.cols !== 0 || sheet.height % options.rows !== 0) console.log(`note: ${sheet.width}x${sheet.height} does not split evenly into ${options.cols}x${options.rows}; cells are ${cellWidth}x${cellHeight}, the rest is dropped`);
	const corner = pixelAt(sheet.rgba, sheet.width, 0, 0);
	const fill = options.key ? [
		0,
		0,
		0,
		0
	] : corner;
	const frames = [];
	for (let index = 0; index < options.frameCount; index += 1) {
		const frame = crop(sheet.rgba, sheet.width, index % options.cols * cellWidth, Math.floor(index / options.cols) * cellHeight, cellWidth, cellHeight);
		if (options.key) keyColor(frame, options.key, options.fuzz);
		frames.push(frame);
	}
	if (options.center && !options.align) console.error("--center has no effect without --align");
	if (options.align) {
		const keyed = options.key !== void 0 || corner[3] === 0;
		alignFrames(frames, cellWidth, cellHeight, fill, options.center, (index, rgba) => {
			const alpha = rgba[index + 3] ?? 0;
			if (keyed) return alpha === 0;
			return alpha === 0 || withinFuzz(rgba[index] ?? 0, rgba[index + 1] ?? 0, rgba[index + 2] ?? 0, corner[0], corner[1], corner[2], options.fuzz);
		});
	}
	const framesDir = path.join(options.outDir, "frames");
	await mkdir(framesDir, { recursive: true });
	const prefix = `${options.name}_`;
	const stale = (await readdir(framesDir)).filter((file) => file.startsWith(prefix) && file.endsWith(".png"));
	await Promise.all(stale.map((file) => rm(path.join(framesDir, file))));
	const durationMs = gifDelayCentiseconds(options.fps) * 10;
	const atlasWidth = options.cols * cellWidth;
	const atlasHeight = options.rows * cellHeight;
	const atlas = buildAtlas(frames, options.cols, options.rows, cellWidth, cellHeight, fill);
	const gif = writeGif(frames, cellWidth, cellHeight, durationMs);
	await Promise.all(frames.map((frame, index) => writePng(path.join(framesDir, `${frameFileName(options.name, index)}.png`), frame, cellWidth, cellHeight)));
	await writeFile(path.join(options.outDir, `${options.name}.gif`), gif);
	await writePng(path.join(options.outDir, `${options.name}_atlas.png`), atlas, atlasWidth, atlasHeight);
	await writeFile(path.join(options.outDir, `${options.name}.json`), atlasJson(options.name, options.frameCount, options.cols, options.rows, cellWidth, cellHeight, atlasWidth, atlasHeight, options.fps, durationMs));
	const last = frameFileName(options.name, options.frameCount - 1);
	console.log(`sheet   ${options.sheetPath} (${sheet.width}x${sheet.height}) -> ${options.frameCount} frames of ${cellWidth}x${cellHeight}`);
	console.log(`frames  ${path.join(framesDir, `${frameFileName(options.name, 0)}.png`)} ... ${last}.png`);
	console.log(`gif     ${path.join(options.outDir, `${options.name}.gif`)} (${options.fps} fps, ${durationMs} ms per frame, loops forever)`);
	console.log(`atlas   ${path.join(options.outDir, `${options.name}_atlas.png`)} (${atlasWidth}x${atlasHeight}) + ${path.join(options.outDir, `${options.name}.json`)}`);
}
// slice.ts
/**
* Cut a sprite sheet into equal frames, then write a looping GIF, a clean atlas
* PNG, and a TexturePacker JSON Hash atlas (Phaser's load.atlas).
*
* Port of vargHQ/skills gpt-image-26-sprite-sheet scripts/slice.sh (MIT).
* The 4×4 sheet spec in SKILL.md is credited to @SSSS_CRYPTOMAN.
*
* Usage: node dist/slice.js <sheet.png> <cols> <rows> [options]
*   --fps N        playback speed for the GIF and the JSON meta (default 12)
*   --frames N     use only the first N cells, in reading order (default cols x rows)
*   --key COLOR    make this background colour transparent, e.g. white or "#ffffff"
*   --fuzz P       colour tolerance for --key and --align, in percent (default 8)
*   --align        move every frame so the feet sit on one ground line (the median bottom edge)
*   --center       with --align, also centre every frame on the median horizontal centre
*   --name NAME    frame and file prefix (default: the sheet's file name)
*   --out DIR      output folder (default: <sheet folder>/<name>_sprites)
*
* Writes DIR/frames/NAME_00.png..., DIR/NAME.gif, DIR/NAME_atlas.png, DIR/NAME.json.
* A multi-page image (a native GIF) is laid out as one horizontal strip first.
*/
try {
	await sliceSheet(parseOptions(process.argv.slice(2)));
	process.exit(0);
} catch (error) {
	if (error instanceof CliError) console.error(error.message);
	else if (error instanceof Error) console.error(error.stack ?? error.message);
	else console.error(String(error));
	process.exit(1);
}
export {};

//# sourceMappingURL=slice.js.map