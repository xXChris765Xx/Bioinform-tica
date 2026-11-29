import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    base: './',
    publicDir: false,
    resolve: {
        alias: [
            { find: 'three/addons', replacement: path.resolve(projectRoot, 'vendor/three/examples/jsm') },
            { find: 'three', replacement: path.resolve(projectRoot, 'vendor/three/build/three.module.js') }
        ]
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        assetsInlineLimit: 4096,
        target: 'es2022'
    },
    plugins: [{
        name: 'copy-runtime-data',
        apply: 'build',
        async closeBundle() {
            for (const [source, destination] of [
                ['assets', 'assets'],
                ['models', 'models'],
                ['vendor/chart.js', 'vendor/chart.js']
            ]) {
                const outputPath = path.resolve(projectRoot, 'dist', destination);
                await mkdir(path.dirname(outputPath), { recursive: true });
                await cp(path.resolve(projectRoot, source), outputPath, { recursive: true });
            }
        }
    }]
});
