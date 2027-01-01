/* Anglais Facile : tout est gardé sur le téléphone pour jouer sans connexion */
const V='anglais-v2';
const FILES=['./','index.html','data.js','manifest.webmanifest','fredoka.woff2','icon-192.png','icon-512.png','icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
/* n'efface que les anciennes copies de ce jeu : les autres jeux du même site gardent les leurs */
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k.startsWith('anglais-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const keep=r=>{if(r&&r.ok){const c=r.clone();caches.open(V).then(x=>x.put(r.url,c)).catch(()=>{})}return r};
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* police, icônes : lus directement sur le téléphone (ils changent avec le numéro de version ci-dessus) */
  if(/\.(js|woff2|png|webmanifest)$/.test(u.pathname)){
    e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(keep)));return}
  /* page du jeu : réseau d'abord pour recevoir les mises à jour, mais 3 s au plus, sinon la copie gardée */
  const net=fetch(e.request,{cache:'no-cache'}).then(keep);
  const old=()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'));
  e.respondWith(new Promise(res=>{let done=0;const fin=r=>{if(!done&&r){done=1;res(r)}};
    const t=setTimeout(()=>old().then(fin),3000);
    net.then(r=>{clearTimeout(t);fin(r)},()=>{clearTimeout(t);old().then(r=>{fin(r);if(!r)res(Response.error())})})}));
});
