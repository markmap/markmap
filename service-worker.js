// Pages come from the network, and from the cache when offline. The build fills in the version.
const CACHE = 'site-1798302189173';

self.addEventListener('install', () => {
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			// Also removes the caches of the old SvelteKit site.
			for (const key of await caches.keys()) {
				if (key !== CACHE) await caches.delete(key);
			}
			await self.clients.claim();
		})(),
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET' || request.headers.has('range')) return;
	if (request.cache === 'only-if-cached') return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		(async () => {
			const cache = await caches.open(CACHE);
			// Their names are hashes, so they never change.
			if (url.pathname.startsWith('/_astro/')) {
				const cached = await cache.match(request);
				if (cached) return cached;
			}
			try {
				const response = await fetch(request);
				if (response.ok) event.waitUntil(cache.put(request, response.clone()));
				return response;
			} catch (error) {
				const cached = await cache.match(request);
				if (cached) return cached;
				throw error;
			}
		})(),
	);
});
