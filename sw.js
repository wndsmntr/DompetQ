const C='dompet-v14',F=['./','index.html','sync.js','peringatan.js','manifest.json','icon-192.png','icon-512.png'],X=["https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap", "https://cdn.tailwindcss.com", "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(async c=>{
await c.addAll(F.map(u=>new Request(u,{cache:'reload'})));
await Promise.all(X.map(async u=>c.put(u,await fetch(u,{mode:'no-cors'}))));
await skipWaiting()})));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!=C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!='GET'||new URL(e.request.url).hostname.endsWith('.supabase.co'))return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{const k=n.clone();if(n.ok||n.type=='opaque')caches.open(C).then(c=>c.put(e.request,k));return n})))});
