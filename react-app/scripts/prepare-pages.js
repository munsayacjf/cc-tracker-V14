import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd());
const dist = resolve(root, 'dist');
await mkdir(dist, { recursive: true });

// GitHub Pages serves the site under /cc-tracker-V14/ and does not support
// server rewrites. Copy index.html to 404.html so deep SPA routes load the app.
await copyFile(resolve(dist, 'index.html'), resolve(dist, '404.html'));

// Vite's configured publicDir is ../assets, so react-app/public is not copied
// automatically. Publish the standalone policy page explicitly at the site root.
await copyFile(resolve(root, 'public/terms.html'), resolve(dist, 'terms.html'));

console.log('Prepared GitHub Pages SPA fallback and terms page.');
