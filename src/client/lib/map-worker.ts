/**
 * Points MapLibre at the locally bundled web worker.
 *
 * MapLibre creates its decoding workers with a single `new Worker(url)` and
 * never retries. If that one request fails (a cold cache plus one flaky
 * connection is enough) the map never loads, and it does so without reporting
 * an error the app can react to. So in production the script is fetched here
 * once — with retries — and handed over as a blob URL, which cannot fail at
 * worker-creation time.
 *
 * In dev, `?url` resolves to Vite's transformed module (it imports
 * `/@vite/client`), so it is only usable as a worker URL directly.
 *
 * The synchronous `setWorkerUrl` below matters either way: `@/components/ui/map`
 * falls back to a CDN-hosted worker copy when no URL is configured, which the
 * repo's no-remote-assets rule (AGENTS.md #8) forbids. Import this module
 * before that one.
 */
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

const dev = import.meta.env.DEV;
setWorkerUrl(workerUrl);

const ATTEMPTS = 3;
let pending: Promise<void> | null = null;

/**
 * Make the worker ready to be created. Resolves immediately in dev; in a
 * production build it fetches the script (retrying a flaky request) and points
 * MapLibre at a blob copy. Rejects only after every attempt failed, and can be
 * called again to retry.
 */
export function prepareMapWorker(): Promise<void> {
	if (dev) return Promise.resolve();
	if (pending) return pending;

	pending = (async () => {
		let lastError: unknown;

		for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
			try {
				const response = await fetch(workerUrl);
				if (!response.ok) {
					throw new Error(`worker script: HTTP ${response.status}`);
				}
				const source = await response.text();
				setWorkerUrl(
					URL.createObjectURL(
						new Blob([source], { type: "text/javascript" }),
					),
				);
				return;
			} catch (error) {
				lastError = error;
				if (attempt < ATTEMPTS) {
					await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
				}
			}
		}

		throw lastError instanceof Error
			? lastError
			: new Error("the map worker script could not be loaded");
	})().catch((error) => {
		// Let a later call try again instead of caching the failure.
		pending = null;
		throw error;
	});

	return pending;
}
