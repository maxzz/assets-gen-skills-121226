export function print_GifLine(inputPath: string, width: number, height: number, frames: number, durationMs: number, bytes: number): void {
    console.log(`GIF   ${inputPath}`);
    console.log(`      ${width}x${height}, ${frames} frames, ${seconds(durationMs)} s per loop, ${kb(bytes)}`);
}

export function print_WebpLine(outputPath: string, bytes: number, gifBytes: number, tool: string, quality: number): void {
    console.log(`WebP  ${outputPath}  ${kb(bytes)}  (${pct(bytes, gifBytes)} of the GIF, via ${tool}, quality ${quality})`);
}

export function print_Mp4Line(outputPath: string, bytes: number, gifBytes: number, durationMs: number, loops: number, crf: number, bg: string): void {
    console.log(
        `MP4   ${outputPath}  ${kb(bytes)}  (${pct(bytes, gifBytes)} of the GIF, ${seconds(durationMs * loops)} s = ${loops} loop(s), crf ${crf}, bg ${bg})`,
    );
}

//---------------------------------------------------------------------------

function kb(bytes: number): string {
    return `${Math.round(bytes / 1024)} KB`;
}

function pct(part: number, whole: number): string {
    return `${whole > 0 ? Math.round((100 * part) / whole) : 0}%`;
}

function seconds(ms: number): string {
    return (ms / 1000).toFixed(2);
}
