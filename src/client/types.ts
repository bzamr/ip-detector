/** Shared types for the client app, mirroring the worker's payload shapes. */

export interface GeoData {
	ip: string | null;
	cfRay: string | null;
	geo: {
		country: string | null;
		city: string | null;
		region: string | null;
		regionCode: string | null;
		continent: string | null;
		postalCode: string | null;
		latitude: string | null;
		longitude: string | null;
		timezone: string | null;
		isEUCountry: string | null;
	};
	network: {
		asn: number | null;
		asOrganization: string | null;
		colo: string | null;
	};
	connection: {
		httpProtocol: string | null;
		tlsVersion: string | null;
		tlsCipher: string | null;
		rtt: number | null;
	};
	client: {
		userAgent: string | null;
		acceptLanguage: string | null;
	};
}

/** The visitor's exit identity, subset of GeoData the verdict engine needs. */
export interface ExitData {
	ip: string | null;
	asn: number | null;
	org: string | null;
	country: string | null;
}

export interface EnrichInfo {
	asn: number | null;
	org: string | null;
	country: string | null;
	city: string | null;
}

/** One deduplicated resolver observed during a probe run. */
export interface ProbeRecord {
	ip: string;
	geo: string | null;
	ecs: string | null;
	hits: number;
}

/** A resolver row after enrichment, ready for the results table. */
export interface ResolverRow extends ProbeRecord {
	info: EnrichInfo | null;
}

export interface DohRecord {
	name: string;
	type: number;
	TTL: number;
	data: string;
}

export interface DohResponse {
	Status: number;
	AD?: boolean;
	Answer?: DohRecord[];
	Authority?: DohRecord[];
}

export interface PtrResponse {
	ip: string | null;
	ptr: string[] | null;
}

export type ProbeMode = "standard" | "extended";

export type VerdictKind = "safe" | "public" | "leak" | "generic";

export interface Verdict {
	kind: VerdictKind;
	title: string;
	detail: string;
	destructive: boolean;
}

export interface WebRtcResult {
	supported: boolean;
	publicIps: string[];
	localIps: string[];
	mdns: number;
}
