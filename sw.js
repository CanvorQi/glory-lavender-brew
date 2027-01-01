// Offline support. Code: network first, so a new push shows up at once.
// Heavy assets: cache first. Raise ASSETS_VERSION after changing a model, texture, font or vendor file.
const ASSETS_VERSION = 'v2';
const CODE = 'glb-code', ASSETS = `glb-assets-${ASSETS_VERSION}`;
const code = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css',
  ...['main', 'data', 'state', 'nav', 'world', 'flora', 'cafe', 'actors', 'ui', 'audio', 'interiors'].map(f => `js/${f}.js`),
  ...['Amelia', 'Conrad', 'Gracie', 'Julian', 'Melina', 'Sophie', 'Stefan', 'Walter', 'Rosa', 'Bruno', 'Henry', 'Hana', 'Theo'].map(f => `data/${f}.json`)];
const assets = ['vendor/three.min.js', 'fonts/Sora-Light.ttf', 'fonts/Sora-Medium.ttf', 'icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png',
  // Music is not listed: it is stored the first time it plays
  ...['steps', 'talk-woman', 'talk-man', 'build', 'click', 'door', 'cash', 'coins', 'rain', 'wind'].map(f => `audio/${f}.mp3`),
  ...['village', 'nature', 'interior'].map(f => `models/${f}.glb`),
  ...['animations', 'Casual_Female', 'Casual_Male', 'Casual2_Female', 'Casual2_Male', 'Casual3_Female', 'Casual3_Male', 'Casual_Bald', 'Chef_Female', 'Chef_Male', 'OldClassy_Female', 'OldClassy_Male',
    'Doctor_Female_Young', 'Worker_Male', 'Pirate_Male', 'Suit_Female', 'Suit_Male', 'Cowboy_Male', 'Witch', 'Wizard', 'Elf', 'Kimono_Female', 'Viking_Male'].map(f => `models/characters/${f}.glb`)];

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(CODE).then(c => c.addAll(code.map(u => new Request(u, { cache: 'reload' })))),
    caches.open(ASSETS).then(c => c.addAll(assets)),
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('glb-') && k !== CODE && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (/^(models|fonts|vendor|icons|audio)\//.test(path)) {
    e.respondWith(caches.open(ASSETS).then(async c => {
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(caches.open(CODE).then(async c => {
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
      if (hit) return hit;
      throw err;
    }
  }));
});
