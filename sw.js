// Made by tools/make_web.py. Everything is answered from the copy on the device; a new version is fetched in the background and used from the next start.
const V = 'aeromoto-54626997fb60', SONG = 'music/magic.mp3', CORE = ["./", "manifest.webmanifest", "icon180.png", "icon192.png", "js/airliner.js", "js/audio.js", "js/bake.js", "js/bike.js", "js/birds.js", "js/city.js", "js/dares.js", "js/far.js", "js/fx.js", "js/ghosts.js", "js/ground.js", "js/hud.js", "js/main.js", "js/post.js", "js/rider.js", "js/rides.js", "js/shared.js", "js/terrain.js", "js/trails.js", "js/worlds.js", "vendor/BufferGeometryUtils.js", "vendor/GLTFLoader.js", "vendor/three.module.min.js", "assets/skytile.png", "assets/wall.jpg", "assets/clouds.png", "assets/bike.json", "assets/rider.json", "sfx/land.mp3", "sfx/smash.mp3", "sfx/tinkle.mp3", "sfx/whoosh.mp3", "sfx/jet.mp3", "sfx/bird.mp3", "sfx/wing.mp3", "sfx/wood.mp3", "sfx/wreck.mp3", "sfx/splash.mp3", "sfx/bounce.mp3", "sfx/chute.mp3", "sfx/ignite.mp3", "sfx/rev.mp3", "sfx/hiss.mp3", "sfx/cheer.mp3", "sfx/eng1.mp3", "sfx/eng2.mp3", "sfx/eng3.mp3", "sfx/eng4.mp3", "sfx/wind.mp3", "sfx/flap.mp3", "sfx/burn.mp3", "sfx/roll.mp3", "sfx/water.mp3"];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'no-cache' }))))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('aeromoto-') && n !== V).map(n => caches.delete(n))))));
addEventListener('message', e => { if (e.data === 'song') e.waitUntil((async () => { const c = await caches.open(V); if (!await c.match(SONG)) await c.add(SONG); e.source?.postMessage('saved'); })().catch(() => { })); });
addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }); if (!hit) return fetch(q);
    const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.get('range') || ''); if (!m || !(m[1] || m[2])) return hit;
    // players ask for the song in slices
    const b = await hit.blob(), a = m[1] ? +m[1] : Math.max(0, b.size - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], b.size - 1) : b.size - 1;
    if (a >= b.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${b.size}` } });
    return new Response(b.slice(a, z + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': z - a + 1, 'Content-Range': `bytes ${a}-${z}/${b.size}` } });
  })());
});
