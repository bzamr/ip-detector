/** Typed fetchers for the worker's JSON endpoints. */

import type { DohResponse, EnrichInfo, GeoData, PtrResponse } from "@/types";

async function getJson<T>(url: string): Promise<T> {
	const res = await fetch(url, { cache: "no-store" });
	const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
	if (!res.ok || !json) {
		throw new Error(json?.error || `Request failed (${res.status})`);
	}
	return json;
}

export function getGeo(): Promise<GeoData> {
	return getJson<GeoData>("/json");
}

export function enrichIp(ip: string): Promise<EnrichInfo | null> {
	return getJson<EnrichInfo>(`/dns/api/enrich?ip=${encodeURIComponent(ip)}`);
}

export function lookup(name: string, type: string): Promise<DohResponse> {
	return getJson<DohResponse>(
		`/dns/api/lookup?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`,
	);
}

export function getPtr(): Promise<PtrResponse> {
	return getJson<PtrResponse>("/dns/api/ptr");
}
