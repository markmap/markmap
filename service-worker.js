/**
 * The pages in PAGES are served from the cache, one complete version at a time. A new version is cached
 * in the background and takes over on the next navigation. Other pages come from the network, and from
 * the cache when offline.
 *
 * The build fills in these values, see lib/service-worker.ts.
 */
const CACHE = 'markmap-e97f58de802d58190b38fbc6959ac2757e88c795';
const PAGES = ["/","/editor"];
const ASSETS = ["/_astro/_...id_.astro_astro_type_script_index_0_lang.BLYOqZnt.js","/_astro/base.CziU7t7r.css","/_astro/base.astro_astro_type_script_index_0_lang.BJWbUI9h.js","/_astro/browser.LKd4aHTC.js","/_astro/buttons.esm.MPvp2ZEu.js","/_astro/client-math.BsDCoBI2.js","/_astro/client.BcEEViTc.js","/_astro/client.CCVPXjLG.js","/_astro/client.DdGc_JXD.js","/_astro/common.RP9ddNkD.js","/_astro/create-subscriber.BwpXeRZX.js","/_astro/defineProperty.oY8qjxLG.js","/_astro/dist.2QYap7_o.js","/_astro/dist.B2PVM5C7.js","/_astro/dist.BCdgrx0T.js","/_astro/dist.BPmqx5H0.js","/_astro/dist.BTvWvWjz.js","/_astro/dist.C3D9Kd81.js","/_astro/dist.DLvxDWRf.js","/_astro/dist.ueZjk_gD.js","/_astro/editor.BJewP9iH.js","/_astro/full.xHA7HYFq.js","/_astro/header.astro_astro_type_script_index_0_lang.D3K3McNv.js","/_astro/highlight-BfbLLkio.BFyxcnmv.js","/_astro/index-client.GKFl_6am.js","/_astro/index-client.Qg3zdDho.js","/_astro/index.astro_astro_type_script_index_0_lang.BsBfcNJQ.js","/_astro/lib.Cthz3dva.js","/_astro/maps.EHUZ_P0U.js","/_astro/maps.rnGdfVPC.js","/_astro/mathjax-ClZ0hICZ.DGiivwOf.js","/_astro/micromark-factory-space.DA2gwBCF.js","/_astro/micromark-util-character.n10rLxuq.js","/_astro/notes-html-CDRZqjjQ.B5DKQ4UM.js","/_astro/notes-html-CDRZqjjQ.C1VqO13e.js","/_astro/preload-helper.C6Vm2uMQ.js","/_astro/rolldown-runtime.BLXQ4ufn.js","/_astro/sample.Bh6vFDBh.js","/_astro/shapes-Bx9ID-CD.25Khjuns.js","/_astro/toast.CYpN_Vmk.js","/_astro/toast.DMpyNHaf.js"];

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			try {
				await install();
			} catch (error) {
				// The version before stays in use, and the browser tries again at the next check.
				await caches.delete(CACHE);
				throw error;
			}
			// Workers from before this one never tell a new version to take over.
			const keys = await caches.keys();
			if (!keys.some((key) => key.startsWith('markmap-') && key !== CACHE))
				await self.skipWaiting();
		})(),
	);
});

async function install() {
	// After a rollback, this version can have a cache from before, which would count as older than the
	// one it replaces.
	await caches.delete(CACHE);
	const cache = await caches.open(CACHE);
	const pages = await Promise.all(
		PAGES.map(async (path) => {
			const response = await download(path, { cache: 'reload' });
			// Right after a deploy, the server may still send the page of the version before.
			const html = await response.clone().text();
			for (const [asset] of html.matchAll(/\/_astro\/[\w.~-]+/g)) {
				if (!ASSETS.includes(asset)) throw new Error(`${path} is from another version`);
			}
			return [path, response];
		}),
	);
	await Promise.all(
		ASSETS.map(async (path) => {
			await cache.put(path, (await matchAny(path)) ?? (await download(path)));
		}),
	);
	// Last, so that a cache with a page also has all that the page needs.
	for (const [path, response] of pages) await cache.put(path, response);
}

async function download(path, init) {
	const response = await fetch(path, init);
	if (!response.ok || response.redirected) throw new Error(`Cannot cache ${path}`);
	return response;
}

self.addEventListener('message', (event) => {
	if (event.data === 'take-over') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			// Tabs that are still open need the assets of the version before, which are gone from the server.
			const others = (await caches.keys()).filter((key) => key !== CACHE);
			for (const key of others.slice(0, -1)) await caches.delete(key);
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

	if (request.mode === 'navigate') {
		self.registration.waiting?.postMessage('take-over');
		event.respondWith(
			PAGES.includes(url.pathname) ? cachedPage(event, url.pathname) : networkFirst(event),
		);
	} else if (url.pathname.startsWith('/_astro/')) {
		// Their names are hashes, so they never change.
		event.respondWith(matchAny(request).then((cached) => cached ?? networkFirst(event)));
	} else {
		event.respondWith(networkFirst(event));
	}
});

/** Uses the newest version that is fully cached, even if its worker is only about to take over. */
async function cachedPage(event, path) {
	return (await matchAny(path)) ?? fetch(event.request, { cache: 'no-cache' });
}

async function networkFirst(event) {
	const { request } = event;
	try {
		// GitHub Pages lets browsers reuse a page for 10 minutes, but after a deploy its assets are gone.
		const response = await fetch(
			request,
			request.mode === 'navigate' ? { cache: 'no-cache' } : undefined,
		);
		if (response.ok) {
			const copy = response.clone();
			event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
		}
		return response;
	} catch (error) {
		const cached = await matchAny(request);
		if (cached) return cached;
		throw error;
	}
}

/** Looks in the newest cache first. `caches.keys()` has the oldest first. */
async function matchAny(request) {
	const keys = await caches.keys();
	while (keys.length) {
		const cached = await (await caches.open(keys.pop())).match(request, { ignoreVary: true });
		if (cached) return cached;
	}
}
