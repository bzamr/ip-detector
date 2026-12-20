import {
	Alert,
	AlertDescription,
	AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { IpMapCard } from "@/components/ip-map";
import { Skeleton } from "@/components/ui/skeleton";
import { CopyButton } from "@/components/copy-button";
import { CurlFooter } from "@/components/curl-footer";
import { Field, FieldList } from "@/components/field";
import { useGeo } from "@/hooks/use-geo";
import { flag } from "@/lib/format";

export function LandingPage() {
	const { loading, error, geo } = useGeo();
	const origin = location.origin;

	const latitude = geo ? Number.parseFloat(geo.geo.latitude ?? "") : Number.NaN;
	const longitude = geo ? Number.parseFloat(geo.geo.longitude ?? "") : Number.NaN;
	const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude);
	const countryLabel = geo?.geo.country
		? `${geo.geo.country} ${flag(geo.geo.country)}`
		: null;
	const mapLabel =
		[geo?.geo.city, countryLabel].filter(Boolean).join(", ") ||
		`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

	const sections: Array<{ title: string; rows: Array<[string, string | null]> }> = geo
		? [
				{
					title: "Location",
					rows: [
						["Country", geo.geo.country ? `${geo.geo.country} ${flag(geo.geo.country)}` : null],
						["City", geo.geo.city],
						["Region", geo.geo.region],
						["Continent", geo.geo.continent],
						["Postal code", geo.geo.postalCode],
						[
							"Coordinates",
							geo.geo.latitude && geo.geo.longitude
								? `${geo.geo.latitude}, ${geo.geo.longitude}`
								: null,
						],
						["Timezone", geo.geo.timezone],
						["EU", geo.geo.isEUCountry ? "Yes" : null],
					],
				},
				{
					title: "Network",
					rows: [
						["ASN", geo.network.asn !== null ? `AS${geo.network.asn}` : null],
						["Organization", geo.network.asOrganization],
						["Data center", geo.network.colo],
					],
				},
				{
					title: "Connection",
					rows: [
						["Protocol", geo.connection.httpProtocol],
						["TLS version", geo.connection.tlsVersion],
						["Cipher", geo.connection.tlsCipher],
						["RTT", geo.connection.rtt !== null ? `${geo.connection.rtt} ms` : null],
					],
				},
				{
					title: "Client",
					rows: [
						["CF-RAY", geo.cfRay],
						["User agent", geo.client.userAgent],
						["Languages", geo.client.acceptLanguage],
					],
				},
			]
		: [];

	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-12 max-[480px]:px-4 max-[480px]:py-8">
			<header className="flex items-baseline justify-between gap-4">
				<div className="text-[0.8rem] tracking-[0.18em] text-muted-foreground">ip-detector</div>
				<div className="flex flex-wrap gap-2">
					<Button variant="ghost" size="sm" render={<a href="/speed" />}>
						Speed test →
					</Button>
					<Button variant="ghost" size="sm" render={<a href="/dns" />}>
						DNS leak test →
					</Button>
				</div>
			</header>

			<h1 className="mb-2 text-2xl font-semibold">Your connection, inspected at the edge</h1>

			{error && (
				<Alert variant="destructive">
					<AlertTitle>Could not load connection data</AlertTitle>
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			<Card size="sm">
				<CardContent className="flex flex-wrap items-center gap-x-4 gap-y-3">
					{loading ? (
						<Skeleton className="h-8 w-64" />
					) : (
						<span className="text-[clamp(1.4rem,5vw,2.4rem)] font-bold break-all">
							{geo?.ip ?? "unknown"}
						</span>
					)}
					{geo && <CopyButton text={() => geo.ip ?? ""} />}
					<Button variant="outline" render={<a href="/dns" />}>
						DNS leak test →
					</Button>
				</CardContent>
			</Card>

			{loading ? (
				<Card size="sm">
					<CardContent>
						<Skeleton className="h-72 w-full" />
					</CardContent>
				</Card>
			) : (
				hasCoords && (
					<IpMapCard latitude={latitude} longitude={longitude} label={mapLabel} />
				)
			)}

			<div className="grid grid-cols-[repeat(auto-fit,minmax(17rem,1fr))] gap-4">
				{loading &&
					[0, 1, 2, 3].map((i) => (
						<Card key={i} size="sm">
							<CardHeader>
								<Skeleton className="h-4 w-24" />
							</CardHeader>
							<CardContent className="space-y-2">
								{[0, 1, 2, 3].map((j) => (
									<Skeleton key={j} className="h-3.5 w-full" />
								))}
							</CardContent>
						</Card>
					))}
				{sections.map(({ title, rows }) => (
					<GeoCard key={title} title={title} rows={rows} />
				))}
			</div>

			<CurlFooter
				origin={origin}
				lines={[
					{ path: "/json", desc: "full detail as JSON" },
					{ path: "/headers", desc: "raw headers & request.cf" },
					{ path: "/dns/api/lookup?name=example.com&type=A", desc: "DNS records via DoH" },
				]}
			/>
		</div>
	);
}

function GeoCard({ title, rows }: { title: string; rows: Array<[string, string | null]> }) {
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>{title}</CardTitle>
			</CardHeader>
			<CardContent>
				<FieldList>
					{rows.map(([label, value]) => (
						<Field key={label} label={label} value={value} />
					))}
				</FieldList>
			</CardContent>
		</Card>
	);
}
