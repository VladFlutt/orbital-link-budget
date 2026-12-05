import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const root = path.resolve('dist');
async function walk(dir) { const entries = await readdir(dir, { withFileTypes: true }); return (await Promise.all(entries.map(e=>e.isDirectory()?walk(path.join(dir,e.name)):path.join(dir,e.name)))).flat(); }
const files = (await walk(root)).filter(f=>!f.endsWith('/sw.js'));
const hash = createHash('sha256');
hash.update(await readFile(import.meta.filename));
for (const file of files.sort()) { hash.update(path.relative(root,file)); hash.update(await readFile(file)); }
const version = hash.digest('hex').slice(0,16);
const assets = files.map(f=>`/${path.relative(root,f).split(path.sep).join('/')}`);
await writeFile(path.join(root,'sw.js'), `// Generated from the complete build. A failed precache never replaces a working release.
const CACHE = 'orbital-${version}';
const ASSETS = ${JSON.stringify(['/',...assets])};
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('orbital-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if(event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/index.html')));
    return;
  }
  // Build assets are identical for all same-origin callers. Ignore preview-server Vary: Origin.
  event.respondWith(caches.match(event.request, {ignoreVary:true}).then(hit => hit || fetch(event.request)));
});
`);
console.log(`Offline cache generated: ${assets.length} assets, ${version}`);
