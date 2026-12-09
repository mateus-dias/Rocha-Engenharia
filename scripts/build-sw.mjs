import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
async function walk(dir) {
  const paths = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const path = dir + "/" + e.name;
    if (e.isDirectory()) paths.push(...(await walk(path)));
    else paths.push(path);
  }
  return paths;
}
const directory = process.env.ROCHA_DIST || "dist";
const files = (await walk(directory)).filter(
  (f) =>
    !f.endsWith("sw.js") &&
    !f.endsWith("_redirects") &&
    !f.endsWith("_headers"),
);
const hash = createHash("sha256");
for (const f of files) hash.update(await readFile(f));
const cache = "rocha-demo-" + hash.digest("hex").slice(0, 12),
  urls = files.map((f) => "/" + f.slice(directory.length + 1));
urls.push("/");
await writeFile(
  directory + "/sw.js",
  `const CACHE=${JSON.stringify(cache)};const URLS=${JSON.stringify(urls)};self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(URLS)).then(()=>self.skipWaiting()))});self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rocha-demo-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});self.addEventListener('push',event=>{let d={};try{d=event.data.json()}catch{}event.waitUntil(self.registration.showNotification(d.title||'Rocha Engenharia',{body:d.body||'Confira seus avisos no sistema.',icon:'/logo.png',badge:'/logo.png',tag:d.tag||'rocha',data:{url:'/cronograma'}}))});self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/cronograma'))});self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin||new URL(event.request.url).pathname.startsWith('/.netlify/'))return;if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/index.html')));return}event.respondWith(caches.match(event.request).then(found=>found||fetch(event.request)))});`,
);
console.log(
  "Service Worker gerado:",
  cache,
  "•",
  urls.length,
  "recursos locais",
);
