/**
 * DNS leak probe engine.
 *
 * Each probe fetches `https://edns.ip-api.com/json?x=<unique>`; the apex 302s
 * to a fresh random `<token>.edns.ip-api.com` subdomain, which the browser must
 * resolve through the system DNS path. ip-api's authoritative nameserver logs
 * which recursive resolver asked, and the JSON response (correlated by that
 * qname) reveals it. Tokens the service didn't generate 404, so we never
 * self-generate names — every apex request produces one unique resolution.
 */

import type { ProbeMode, ProbeRecord } from "@/types";

const MODES: Record<ProbeMode, { count: number; gapMs: number }> = {
	standard: { count: 8, gapMs: 350 },
	extended: { count: 25, gapMs: 800 },
};

const PROBE_TIMEOUT_MS = 10_000;

export interface ProbeProgress {
	done: number;
	total: number;
}

export interface ProbeRunResult {
	records: ProbeRecord[];
	okCount: number;
}

function randomHexToken(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
	return Promise.race([
		p,
		new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
	]);
}

interface DnsProbeResponse {
	dns?: { ip?: unknown; geo?: unknown; ecs?: unknown };
}

function record(results: Map<string, ProbeRecord>, data: DnsProbeResponse["dns"]): void {
	if (!data || typeof data.ip !== "string" || !data.ip) return;
	const existing = results.get(data.ip) ?? { ip: data.ip, geo: null, ecs: null, hits: 0 };
	existing.hits++;
	if (typeof data.geo === "string" && data.geo) existing.geo = data.geo;
	if (typeof data.ecs === "string" && data.ecs) existing.ecs = data.ecs;
	results.set(data.ip, existing);
}

async function probe(results: Map<string, ProbeRecord>, seq: number): Promise<boolean> {
	const url = `https://edns.ip-api.com/json?x=${randomHexToken()}-${seq}`;
	try {
		const res = await fetch(url, { cache: "no-store" });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const json = (await res.json()) as DnsProbeResponse;
		record(results, json.dns);
		return true;
	} catch {
		return false;
	}
}

export const probeModes = MODES;

/**
 * Fires `count + 1` staggered probes (probe 0 doubles as the availability
 * check — a first success proves the apex-redirect flow works). Resolves with
 * the deduplicated resolver records and how many probes were readable.
 */
export async function runProbes(
	mode: ProbeMode,
	onProgress?: (progress: ProbeProgress) => void,
): Promise<ProbeRunResult> {
	const { count, gapMs } = MODES[mode];
	const results = new Map<string, ProbeRecord>();
	const total = count + 1;
	let done = 0;
	let okCount = 0;

	const step = (p: Promise<boolean | null>): Promise<boolean | null> =>
		p.then((ok) => {
			done++;
			if (ok === true) okCount++;
			onProgress?.({ done, total });
			return ok;
		});

	// Probe 0 runs immediately; the rest are staggered by gapMs.
	await step(probe(results, 0));
	for (let seq = 1; seq <= count; seq++) {
		await new Promise((resolve) => setTimeout(resolve, gapMs));
		await step(withTimeout(probe(results, seq), PROBE_TIMEOUT_MS));
	}

	return { records: [...results.values()], okCount };
}
