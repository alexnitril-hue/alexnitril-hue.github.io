/* Garde Geoscut sur le téléphone pour l'ouvrir sans Internet. Aucun dessin ne passe par ici.
   Les fichiers sont rangés dans IndexedDB et non dans « caches » : d'autres applications publiées
   à la même adresse effacent tous les caches qui ne sont pas les leurs. */
const V = '8d65a038794d/', FICHIERS = ['./', 'manifest.json', 'icone-192.png', 'icone-512.png'];
const attendre = r => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
const base = () => { const r = indexedDB.open('geoscut-hors-ligne', 1); r.onupgradeneeded = () => r.result.createObjectStore('fichiers'); return attendre(r); };
async function ecrire(fn) {
  const b = await base();
  try { await new Promise((ok, non) => { const t = b.transaction('fichiers', 'readwrite'); fn(t.objectStore('fichiers')); t.oncomplete = ok; t.onerror = t.onabort = () => non(t.error); }); }
  finally { b.close(); }
}
async function lire(cle) {
  const b = await base();
  try { return await attendre(b.transaction('fichiers').objectStore('fichiers').get(cle)); } finally { b.close(); }
}
async function installer() {
  const lus = await Promise.all(FICHIERS.map(async f => {
    const r = await fetch(new Request(f, { cache: 'reload' })); if (!r.ok) throw new Error(f + ' : ' + r.status);
    return [V + f, { type: r.headers.get('content-type') || '', octets: await r.arrayBuffer() }];
  }));
  await ecrire(s => lus.forEach(([cle, v]) => s.put(v, cle)));
  await self.skipWaiting();
}
async function nettoyer() {
  await ecrire(s => { s.getAllKeys().onsuccess = e => e.target.result.filter(c => !c.startsWith(V)).forEach(c => s.delete(c)); });
  await self.clients.claim();
}
async function repondre(q) {
  const nom = q.mode === 'navigate' ? './' : new URL(q.url).pathname.split('/').pop();
  const f = FICHIERS.includes(nom) && await lire(V + nom).catch(() => null);
  return f ? new Response(f.octets, { headers: { 'content-type': f.type } }) : fetch(q);
}
self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => e.waitUntil(nettoyer()));
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(repondre(e.request));
});
