import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd());
const dist = resolve(root, 'dist');
const publicDir = resolve(dist, 'public');
await mkdir(publicDir, { recursive: true });

// GitHub Pages serves the site under /cc-tracker-V14/ and does not support
// server rewrites. Copy index.html to 404.html so deep SPA routes load the app.
await copyFile(resolve(dist, 'index.html'), resolve(dist, '404.html'));

// The terms page is stored in public/ and copied to the published root by Vite.
// Keep the exact filename case for the static page URL.
console.log('Prepared GitHub Pages SPA fallback and static assets.');
