import { defineConfig } from "vite";

// Node CLI, not a browser bundle. `build.ssr` selects the Node platform so
// node: built-ins stay as imports. This skill has no npm runtime
// dependencies: it spawns ffmpeg/gif2webp/magick when they are on PATH.
export default defineConfig({
    publicDir: false,
    build: {
        ssr: 'gif2web.ts',
        outDir: 'dist',
        emptyOutDir: true,
        copyPublicDir: false,
        minify: false,
        sourcemap: true,
        target: 'node20',
        rolldownOptions: {
            external: [/^node:/],
            output: {
                banner: '#!/usr/bin/env node',
                entryFileNames: 'gif2web.js',
            },
        },
    },
});
