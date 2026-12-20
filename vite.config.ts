import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
const version = JSON.parse(readFileSync('./package.json', 'utf8')).version;
// Only in the built app: the dev server needs inline scripts
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://*.anilist.co; connect-src 'self' https://graphql.anilist.co https://www.omdbapi.com; object-src 'none'; base-uri 'none'; form-action 'none'";
const addCsp = { name: 'csp', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend' as const, attrs: { 'http-equiv': 'Content-Security-Policy', content: csp } }] };
export default defineConfig({ base: './', plugins: [react(), addCsp], define: { __VERSION__: JSON.stringify(version) }, build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }, test: { include: ['src/**/*.test.ts'] } });
