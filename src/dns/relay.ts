/**
 * RFC 8484 (DoH) wire-format relay for the personal /dns-query endpoint.
 *
 * The endpoint decodes inbound DNS wire messages (GET `?dns=` base64url or POST
 * body), relays them as POST to the configured upstream DoH resolver, and
 * returns the upstream wire response with a TTL-based Cache-Control header so
 * client-side caches can honor DNS TTLs. This module knows nothing about auth
 * or routing — see src/index.tsx.
 */

const WIRE_CONTENT_TYPE = "application/dns-message";
export const DNS_HEADER_SIZE = 12;

export interface DnsRelayResult {
	body: ArrayBuffer;
	cacheControl: string;
}

/** Decode an RFC 8484 `?dns=` parameter (base64url, unpadded) into wire bytes. */
export function decodeDnsQueryParam(param: string | undefined): Uint8Array | null {
	if (!param) return null;
	let b64 = param.replaceAll("-", "+").replaceAll("_", "/");
	while (b64.length % 4 !== 0) b64 += "=";
	try {
		const bin = atob(b64);
		const wire = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) wire[i] = bin.charCodeAt(i);
		return wire.length >= DNS_HEADER_SIZE ? wire : null;
	} catch {
		return null;
	}
}

/**
 * Minimum TTL across the response's answer records (RFC 8484 §5.1 recommends
 * this for Cache-Control). Returns null when there is nothing cacheable (no
 * answers) or the message is malformed — callers should fall back to no-store.
 */
export function minAnswerTtlSeconds(wire: ArrayBuffer): number | null {
	try {
		const view = new DataView(wire);
		const u8 = new Uint8Array(wire);
		const answerCount = view.getUint16(6);

		let offset = DNS_HEADER_SIZE;
		const questionCount = view.getUint16(4);
		for (let i = 0; i < questionCount; i++) {
			offset = skipName(u8, offset) + 4; // name + qtype + qclass
		}

		let min: number | null = null;
		for (let i = 0; i < answerCount; i++) {
			offset = skipName(u8, offset);
			if (offset + 10 > wire.byteLength) return null;
			const ttl = view.getUint32(offset + 4);
			min = min === null ? ttl : Math.min(min, ttl);
			offset += 10 + view.getUint16(offset + 8); // type+class+ttl+rdlength + rdata
		}
		return min;
	} catch {
		return null;
	}
}

/** Skip a (possibly compressed) domain name; throws on malformed input. */
function skipName(u8: Uint8Array, offset: number): number {
	let guard = 0;
	while (guard++ < 128) {
		if (offset >= u8.length) throw new Error("truncated name");
		const label = u8[offset];
		if (label === 0) return offset + 1;
		if ((label & 0xc0) === 0xc0) return offset + 2; // compression pointer
		offset += 1 + label;
	}
	throw new Error("name loop");
}

/** Relay a wire-format query to the upstream DoH resolver (always as POST). */
export async function relayDnsQuery(
	wire: Uint8Array,
	upstream: string,
): Promise<DnsRelayResult | null> {
	if (!/^https:\/\//.test(upstream)) return null;
	try {
		const res = await fetch(upstream, {
			method: "POST",
			headers: { "content-type": WIRE_CONTENT_TYPE, accept: WIRE_CONTENT_TYPE },
			body: wire,
			signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
		});
		if (!res.ok) return null;
		const body = await res.arrayBuffer();
		const ttl = minAnswerTtlSeconds(body);
		return {
			body,
			cacheControl: ttl === null ? "no-store" : `max-age=${ttl}`,
		};
	} catch {
		return null;
	}
}

/** Constant-time-enough token comparison via SHA-256 digest equality. */
export async function tokenMatches(given: string, expected: string): Promise<boolean> {
	if (given.length === 0 || given.length !== expected.length) return false;
	const enc = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest("SHA-256", enc.encode(given)),
		crypto.subtle.digest("SHA-256", enc.encode(expected)),
	]);
	const av = new Uint8Array(a);
	const bv = new Uint8Array(b);
	let diff = 0;
	for (let i = 0; i < av.length; i++) diff |= av[i] ^ bv[i];
	return diff === 0;
}

export const DOH_WIRE_CONTENT_TYPE = WIRE_CONTENT_TYPE;
