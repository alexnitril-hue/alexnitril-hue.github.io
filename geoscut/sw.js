/* Garde GeosCut sur le téléphone pour l'ouvrir sans Internet. Aucun dessin n'est envoyé sur Internet.
   Les fichiers sont rangés dans IndexedDB et non dans « caches » : d'autres applications publiées
   à la même adresse effacent tous les caches qui ne sont pas les leurs. */
const V = '3ec391b33745/', FICHIERS = ['./', 'manifest.json', 'icone-192.png', 'icone-512.png'];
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
    const r = await fetch(new Request(f + '?v=' + V.slice(0, -1), { cache: 'reload' })); if (!r.ok) throw new Error(f + ' : ' + r.status);
    return [V + f, { type: r.headers.get('content-type') || '', octets: await r.arrayBuffer() }];
  }));
  // Le site peut servir quelques minutes l'ancienne page avec ce nouveau programme : on refuse, le téléphone réessaiera.
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', lus[0][1].octets))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (!(h + '/').startsWith(V.slice(0, -1))) throw new Error('page et programme de versions différentes');
  await ecrire(s => lus.forEach(([cle, v]) => s.put(v, cle)));
  await self.skipWaiting();
}
async function nettoyer() {
  await ecrire(s => { s.getAllKeys().onsuccess = e => e.target.result.filter(c => !c.startsWith(V)).forEach(c => s.delete(c)); });
  await self.clients.claim();
}
/* Les pages d'avant la version 8 ne savent pas se mettre à jour : elles ne répondent pas, on les recharge. Leur dessin en cours est gardé et proposé à l'ouverture. */
async function rechargerAnciennes() {
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const repond = await new Promise(ok => { const m = new MessageChannel(); m.port1.onmessage = () => ok(true); c.postMessage('geoscut-present', [m.port2]); setTimeout(() => ok(false), 4000); });
    if (!repond) await c.navigate(c.url).catch(() => {});
  }
}
async function repondre(q) {
  const nom = q.mode === 'navigate' ? './' : new URL(q.url).pathname.split('/').pop();
  const f = FICHIERS.includes(nom) && await lire(V + nom).catch(() => null);
  return f ? new Response(f.octets, { headers: { 'content-type': f.type } }) : fetch(q);
}
/* « Partager » puis « GeosCut » dans une autre application : le fichier est rangé sur le téléphone, GeosCut l'ouvre au démarrage */
async function recevoir(q) {
  try {
    const x = (await q.formData()).get('fichier');
    if (x && x.size) {
      const v = { nom: x.name, type: x.type, octets: new Uint8Array(await x.arrayBuffer()) }, r = indexedDB.open('geoscut', 1); r.onupgradeneeded = () => r.result.createObjectStore('encours'); const b = await attendre(r);
      try { await new Promise((ok, non) => { const t = b.transaction('encours', 'readwrite'); t.objectStore('encours').put(v, 'recu'); t.oncomplete = ok; t.onerror = t.onabort = () => non(t.error); }); } finally { b.close(); }
    }
  } catch (e) { /* GeosCut s'ouvre quand même */ }
  return Response.redirect('./', 303);
}
self.addEventListener('install', e => e.waitUntil(installer()));
self.addEventListener('activate', e => { const p = nettoyer(); e.waitUntil(p); p.then(rechargerAnciennes); }); // le rechargement attend la fin de l'activation
self.addEventListener('fetch', e => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/recevoir')) return e.respondWith(recevoir(e.request));
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(repondre(e.request));
});
