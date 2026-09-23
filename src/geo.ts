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

const str = (v: unknown): string | null =>
	typeof v === "string" && v.length > 0 ? v : null;

export function extractGeo(
	cf: IncomingRequestCfProperties | undefined,
	headers: Headers,
): GeoData {
	const rtt = typeof cf?.clientTcpRtt === "number"
		? cf.clientTcpRtt
		: typeof cf?.clientQuicRtt === "number" ? cf.clientQuicRtt : null;

	return {
		ip: str(headers.get("CF-Connecting-IP")),
		cfRay: str(headers.get("CF-RAY")),
		geo: {
			country: str(cf?.country),
			city: str(cf?.city),
			region: str(cf?.region),
			regionCode: str(cf?.regionCode),
			continent: str(cf?.continent),
			postalCode: str(cf?.postalCode),
			latitude: str(cf?.latitude),
			longitude: str(cf?.longitude),
			timezone: str(cf?.timezone),
			isEUCountry: cf?.isEUCountry === "1" ? "1" : null,
		},
		network: {
			asn: typeof cf?.asn === "number" ? cf.asn : null,
			asOrganization: str(cf?.asOrganization),
			colo: str(cf?.colo),
		},
		connection: {
			httpProtocol: str(cf?.httpProtocol),
			tlsVersion: str(cf?.tlsVersion),
			tlsCipher: str(cf?.tlsCipher),
			rtt,
		},
		client: {
			userAgent: str(headers.get("User-Agent")),
			acceptLanguage: str(headers.get("Accept-Language")),
		},
	};
}
