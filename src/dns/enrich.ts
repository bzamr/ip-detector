/**
 * ASN/org enrichment for arbitrary IPs (mainly the DNS resolvers the leak test finds).
 * ip-api.com free tier: HTTP only, 45 req/min — fine server-side (the worker's own egress
 * does the geolocation, no DNS sensitivity), and the isolate-lifetime cache keeps the
 * extended test's distinct resolvers well inside the rate limit.
 */

export interface IpInfo {
	asn: number | null;
	org: string | null;
	country: string | null;
	city: string | null;
}

const cache = new Map<string, IpInfo>();
const CACHE_MAX = 256;

const V4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const V6_RE = /^[0-9a-fA-F:]{2,45}$/;

export function isIp(value: string): boolean {
	const v4 = V4_RE.exec(value);
	if (v4) return v4.slice(1).every((o) => Number(o) <= 255);
	return V6_RE.test(value);
}

const timeout = () =>
	typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined;

interface IpApiResponse {
	status?: string;
	country?: string;
	city?: string;
	as?: string;
	asname?: string;
	isp?: string;
}

export async function enrichIp(ip: string): Promise<IpInfo | null> {
	const hit = cache.get(ip);
	if (hit) return hit;
	try {
		const res = await fetch(
			`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,city,as,asname,isp`,
			{ headers: { "user-agent": "ip-detector/1.0" }, signal: timeout() },
		);
		if (!res.ok) return null;
		const j = (await res.json()) as IpApiResponse;
		if (j.status !== "success") return null;
		const m = /^AS(\d+)\b/.exec(j.as ?? "");
		const info: IpInfo = {
			asn: m ? Number(m[1]) : null,
			org: j.asname || j.isp || null,
			country: j.country || null,
			city: j.city || null,
		};
		if (cache.size >= CACHE_MAX) {
			const oldest = cache.keys().next().value;
			if (oldest !== undefined) cache.delete(oldest);
		}
		cache.set(ip, info);
		return info;
	} catch {
		return null;
	}
}
