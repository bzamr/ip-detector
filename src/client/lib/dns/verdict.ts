/**
 * Verdict engine for the DNS leak test: CIDR matching against known public
 * resolver ranges, and a comparison of observed resolver ASNs against the
 * visitor's exit ASN (server-provided from request.cf).
 */

import type { EnrichInfo, ExitData, ProbeRecord, Verdict } from "@/types";

const PUBLIC_NETS: ReadonlyArray<readonly [cidr: string, name: string]> = [
	["1.1.1.0/24", "Cloudflare DNS (1.1.1.1)"],
	["1.0.0.0/24", "Cloudflare DNS (1.1.1.1)"],
	["162.159.36.0/24", "Cloudflare DNS"],
	["162.159.46.0/24", "Cloudflare DNS"],
	["2606:4700:4700::/48", "Cloudflare DNS (1.1.1.1)"],
	["8.8.8.0/24", "Google Public DNS"],
	["8.8.4.0/24", "Google Public DNS"],
	["2001:4860:4860::/48", "Google Public DNS"],
	["9.9.9.0/24", "Quad9"],
	["149.112.112.0/24", "Quad9"],
	["2620:fe::/48", "Quad9"],
	["208.67.222.0/24", "OpenDNS"],
	["208.67.220.0/24", "OpenDNS"],
	["94.140.14.0/24", "AdGuard DNS"],
	["94.140.15.0/24", "AdGuard DNS"],
	["76.76.2.0/23", "NextDNS"],
	["76.76.10.0/24", "NextDNS"],
];

function ipv4Int(ip: string): number | null {
	const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
	if (!m) return null;
	let n = 0;
	for (let i = 1; i <= 4; i++) {
		const o = Number(m[i]);
		if (o > 255) return null;
		n = n * 256 + o;
	}
	return n >>> 0;
}

/** Expand an IPv6 address into 32 nibble hex chars ("2001:db8::1" → "20010db8…"). */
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
	let out = "";
	for (const g of groups) {
		if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
		out += g.toLowerCase().padStart(4, "0");
	}
	return out;
}

export function inCidr(ip: string, cidr: string): boolean {
	const idx = cidr.indexOf("/");
	const base = cidr.slice(0, idx);
	const bits = Number(cidr.slice(idx + 1));
	if (base.includes(":")) {
		const nib = ipv6Nibbles(ip);
		const baseNib = ipv6Nibbles(base);
		if (!nib || !baseNib) return false;
		return nib.slice(0, bits / 4) === baseNib.slice(0, bits / 4);
	}
	const a = ipv4Int(ip);
	const b = ipv4Int(base);
	if (a === null || b === null || bits < 0 || bits > 32) return false;
	if (bits === 0) return true;
	const mask = (~0 << (32 - bits)) >>> 0;
	return (a & mask) === (b & mask);
}

export function publicResolverName(ip: string): string | null {
	for (const [cidr, name] of PUBLIC_NETS) {
		if (inCidr(ip, cidr)) return name;
	}
	return null;
}

/** The verdict for a finished probe run; `enriched` maps resolver IP → detail (or null). */
export function computeVerdict(
	records: ProbeRecord[],
	enriched: Map<string, EnrichInfo | null>,
	exit: ExitData,
): Verdict {
	const exitAsn = typeof exit.asn === "number" ? exit.asn : null;
	const exitOrg = exit.org ?? "";
	const exitDesc = exitAsn !== null
		? `AS${exitAsn}${exitOrg ? ` (${exitOrg})` : ""}`
		: "your exit network";

	const publicName = records
		.map((r) => publicResolverName(r.ip))
		.find((name): name is string => name !== null);

	let sameAsn = 0;
	let diffAsn = 0;
	for (const r of records) {
		const info = enriched.get(r.ip);
		if (exitAsn !== null && info?.asn) {
			if (info.asn === exitAsn) sameAsn++;
			else diffAsn++;
		}
	}

	if (publicName) {
		return {
			kind: "public",
			title: `Public resolver detected — ${publicName}`,
			detail: `Your DNS is handled by ${publicName}, so secure DNS (DoH/DoT) is likely in use. Traffic exits via ${exitDesc}.`,
			destructive: false,
		};
	}
	if (exitAsn !== null && sameAsn > 0 && diffAsn === 0) {
		return {
			kind: "safe",
			title: "No DNS leak detected",
			detail: `All observed resolvers belong to ${exitDesc} — the same network your traffic exits through.`,
			destructive: false,
		};
	}
	if (exitAsn !== null && diffAsn > 0) {
		const outside = new Set<string>();
		for (const r of records) {
			const info = enriched.get(r.ip);
			if (info?.asn && info.asn !== exitAsn) outside.add(info.org || r.ip);
		}
		return {
			kind: "leak",
			title: "Possible DNS leak",
			detail: `DNS queries resolve via ${[...outside].join(", ")} while your traffic exits via ${exitDesc}. If you are on a VPN, your DNS is likely bypassing the tunnel.`,
			destructive: true,
		};
	}
	return {
		kind: "generic",
		title: "Resolvers observed",
		detail: "Your DNS queries traverse the resolvers listed below.",
		destructive: false,
	};
}
