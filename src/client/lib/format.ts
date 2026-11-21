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
