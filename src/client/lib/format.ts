/** Small formatting helpers. */

export function flag(country: string | null | undefined): string {
	if (!country || country.length !== 2 || !/^[A-Z]{2}$/.test(country)) return "";
	return String.fromCodePoint(
		...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
	);
}

export const RCODES: Record<number, string> = {
	0: "NOERROR",
	1: "FORMERR",
	2: "SERVFAIL",
	3: "NXDOMAIN",
	4: "NOTIMP",
	5: "REFUSED",
};

export const TYPE_NAMES: Record<number, string> = {
	1: "A",
	2: "NS",
	5: "CNAME",
	6: "SOA",
	12: "PTR",
	15: "MX",
	16: "TXT",
	257: "CAA",
	28: "AAAA",
	43: "DS",
	48: "DNSKEY",
};

/** Mbps/ms readout: 2 decimals below 10, 1 below 100, integer above. */
export function fmtMbps(v: number | null | undefined): string {
	if (v == null) return "—";
	return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
}

/** "just now" / "5m ago" / "3h ago" / ISO date, for the history table. */
export function relativeTime(ts: number): string {
	const d = Date.now() - ts;
	if (d < 60_000) return "just now";
	if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
	if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
	return new Date(ts).toISOString().slice(0, 10);
}
