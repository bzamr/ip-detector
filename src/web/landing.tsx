import type { GeoData } from "../geo";
import { raw } from "hono/html";
import tw from "./app.css?inline";

const flag = (country: string | null): string => {
	if (!country || country.length !== 2 || !/^[A-Z]{2}$/.test(country)) return "";
	return String.fromCodePoint(...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
};

interface Row {
	label: string;
	value: string | null;
}

const Row = ({ label, value }: Row) => (
	<div class="flex justify-between gap-4 border-b border-dashed border-wire py-1.5 text-[0.85rem] last:border-b-0 max-[480px]:flex-col max-[480px]:gap-1.5">
		<span class="shrink-0 text-key">{label}</span>
		<span class={`break-words text-right max-[480px]:text-left ${value ? "" : "text-dead"}`}>
			{value ?? "—"}
		</span>
	</div>
);

const Card = ({ title, rows }: { title: string; rows: Row[] }) => (
	<section class="rounded-xs border border-frame bg-panel p-5">
		<h2 class="mb-4 text-[0.95rem] font-semibold text-telemetry">{title}</h2>
		{rows.map(({ label, value }) => (
			<Row key={label} label={label} value={value} />
		))}
	</section>
);

const sections = (g: GeoData): Array<{ title: string; rows: Row[] }> => [
	{
		title: "Location",
		rows: [
			{ label: "Country", value: g.geo.country ? `${g.geo.country} ${flag(g.geo.country)}` : null },
			{ label: "City", value: g.geo.city },
			{ label: "Region", value: g.geo.region },
			{ label: "Continent", value: g.geo.continent },
			{ label: "Postal code", value: g.geo.postalCode },
			{
				label: "Coordinates",
				value: g.geo.latitude && g.geo.longitude ? `${g.geo.latitude}, ${g.geo.longitude}` : null,
			},
			{ label: "Timezone", value: g.geo.timezone },
			{ label: "EU", value: g.geo.isEUCountry ? "Yes" : null },
		],
	},
	{
		title: "Network",
		rows: [
			{ label: "ASN", value: g.network.asn !== null ? `AS${g.network.asn}` : null },
			{ label: "Organization", value: g.network.asOrganization },
			{ label: "Data center", value: g.network.colo },
		],
	},
	{
		title: "Connection",
		rows: [
			{ label: "Protocol", value: g.connection.httpProtocol },
			{ label: "TLS version", value: g.connection.tlsVersion },
			{ label: "Cipher", value: g.connection.tlsCipher },
			{ label: "RTT", value: g.connection.rtt !== null ? `${g.connection.rtt} ms` : null },
		],
	},
	{
		title: "Client",
		rows: [
			{ label: "CF-RAY", value: g.cfRay },
			{ label: "User agent", value: g.client.userAgent },
			{ label: "Languages", value: g.client.acceptLanguage },
		],
	},
];

const copyScript = `var b=document.getElementById('copy');if(b){b.hidden=false;b.addEventListener('click',function(){navigator.clipboard.writeText(document.getElementById('ip').textContent).then(function(){b.textContent='Copied!';setTimeout(function(){b.textContent='Copy';},1500);});});}`;

export const Landing = ({ g, origin }: { g: GeoData; origin: string }) => (
	<>
		{raw("<!doctype html>")}
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				<meta name="color-scheme" content="dark" />
				<meta name="theme-color" content="#0f3040" />
				<title>ip-detector — what's my IP?</title>
				<style>{raw(tw)}</style>
			</head>
			<body class="min-h-screen bg-bg px-6 py-12 font-mono text-fg max-[480px]:px-4 max-[480px]:py-8">
				<div class="mx-auto max-w-5xl">
					<div class="text-[0.8rem] tracking-[0.18em] text-telemetry">ip-detector</div>
					<h1 class="mt-2 mb-8 text-2xl font-semibold">Your connection, inspected at the edge</h1>
					<div class="mb-8 flex flex-wrap items-center gap-4 rounded-xs border border-frame-hi bg-panel-hi px-6 py-6 shadow-glow-box">
						<span
							id="ip"
							class="text-[clamp(1.4rem,5vw,2.4rem)] font-bold break-all text-signal text-shadow-glow-ip"
						>
							{g.ip ?? "unknown"}
						</span>
						<button
							id="copy"
							hidden
							class="cursor-pointer rounded-xs border border-frame-max bg-transparent px-3.5 py-1.5 text-[0.85rem] text-signal touch-manipulation transition-[background-color,box-shadow] duration-150 hover:bg-signal/10 hover:shadow-glow-btn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-telemetry"
						>
							Copy
						</button>
					</div>
					<div class="grid grid-cols-[repeat(auto-fit,minmax(17rem,1fr))] gap-4">
						{sections(g).map(({ title, rows }) => (
							<Card key={title} title={title} rows={rows} />
						))}
					</div>
					<footer class="mt-10 rounded-xs border border-frame-api bg-panel-api p-5 text-[0.85rem] leading-[1.9]">
						<div><span class="text-key">$</span> <span class="text-hot">curl</span> <span class="text-telemetry">{origin}/json</span> <span class="text-key">— full detail as JSON</span></div>
						<div><span class="text-key">$</span> <span class="text-hot">curl</span> <span class="text-telemetry">{origin}/headers</span> <span class="text-key">— raw headers &amp; request.cf</span></div>
					</footer>
				</div>
				<script>{raw(copyScript)}</script>
			</body>
		</html>
	</>
);
