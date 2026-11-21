/**
 * Thin client for Cloudflare's DoH JSON API (https://developers.cloudflare.com/1.1.1.1/ip-addresses/).
 * Used by /dns/api/lookup and /dns/api/ptr — queries happen from the worker, never the client,
 * so the client's resolver is never exercised by these (that's what the leak test probes do).
 */

export const DNS_TYPES = new Set([
	"A",
	"AAAA",
	"CNAME",
	"MX",
	"NS",
	"TXT",
	"SOA",
	"CAA",
	"DS",
	"DNSKEY",
]);

export interface DohRecord {
	name: string;
	type: number;
	TTL: number;
	data: string;
}

export interface DohResponse {
	Status: number;
	AD?: boolean;
	CD?: boolean;
	Answer?: DohRecord[];
	Authority?: DohRecord[];
}

const NAME_RE = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?)(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?)*\.?$/;

export function isValidName(name: string): boolean {
	return NAME_RE.test(name);
}

const timeout = () =>
	typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined;

export async function dohQuery(name: string, type: string): Promise<DohResponse | null> {
	try {
		const res = await fetch(
			`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`,
			{ headers: { accept: "application/dns-json" }, signal: timeout() },
		);
		if (!res.ok) return null;
		return (await res.json()) as DohResponse;
	} catch {
		return null;
	}
}

/* Expand an IPv6 address into 32 nibble hex chars ("2001:db8::1" → "20010db8000000000000000000000001"). */
function ipv6Nibbles(ip: string): string | null {
	if (ip.split("::").length > 2) return null;
	const hasElision = ip.includes("::");
	const [headPart, tailPart] = ip.split("::");
	const head = headPart ? headPart.split(":") : [];
	const tail = hasElision && tailPart ? tailPart.split(":") : [];
	if (!hasElision && head.length !== 8) return null;
	const fill = 8 - head.length - tail.length;
	if (fill < 0 || (hasElision && fill === 0)) return null;
	const groups = [...head, ...Array<string>(fill).fill("0"), ...tail];
	if (groups.length !== 8) return null;
	const hex: string[] = [];
	for (const g of groups) {
		if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
		hex.push(g.toLowerCase().padStart(4, "0"));
	}
	return hex.join("");
}

/* Reverse lookup name for an IP, or null if it isn't a parseable v4/v6 address. */
export function reverseName(ip: string): string | null {
	const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
	if (v4) {
		const octets = v4.slice(1).map(Number);
		if (octets.some((o) => o > 255)) return null;
		return `${octets.reverse().join(".")}.in-addr.arpa`;
	}
	if (ip.includes(":")) {
		const nibbles = ipv6Nibbles(ip);
		return nibbles ? `${nibbles.split("").reverse().join(".")}.ip6.arpa` : null;
	}
	return null;
}
