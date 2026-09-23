import type { GeoData } from "./geo";

const esc = (s: string): string =>
	s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const flag = (country: string | null): string => {
	if (!country || country.length !== 2 || !/^[A-Z]{2}$/.test(country)) return "";
	return String.fromCodePoint(...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
};

interface Row {
	label: string;
	value: string | null;
}

const sections = (g: GeoData): Array<{ title: string; rows: Row[] }> => [
	{
		title: "Location",
		rows: [
			{ label: "Country", value: g.geo.country ? `${g.geo.country} ${flag(g.geo.country)}` : null },
			{ label: "City", value: g.geo.city },
			{ label: "Region", value: g.geo.region },
			{ label: "Continent", value: g.geo.continent },
			{ label: "Postal code", value: g.geo.postalCode },
			{ label: "Coordinates", value: g.geo.latitude && g.geo.longitude ? `${g.geo.latitude}, ${g.geo.longitude}` : null },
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

const css = `
:root{color-scheme:dark}
*{margin:0;padding:0;box-sizing:border-box}
body{background:#282828;color:#ebdbb2;font-family:ui-monospace,'JetBrains Mono','Cascadia Code',Menlo,Consolas,monospace;min-height:100vh;padding:3rem 1.5rem}
.wrap{max-width:64rem;margin:0 auto}
.tag{color:#83a598;font-size:.8rem;letter-spacing:.2em;text-transform:uppercase}
h1{color:#fe8019;font-size:1.5rem;margin:.5rem 0 2rem}
.ip-box{background:#1d2021;border:1px solid #3c3836;border-radius:.5rem;padding:1.5rem;display:flex;align-items:center;gap:1rem;flex-wrap:wrap;margin-bottom:2rem}
.ip{color:#8ec07c;font-size:clamp(1.4rem,5vw,2.4rem);font-weight:700;word-break:break-all}
.btn{background:#3c3836;color:#ebdbb2;border:1px solid #504945;border-radius:.375rem;padding:.4rem .8rem;font:inherit;font-size:.85rem;cursor:pointer}
.btn:hover{background:#504945;color:#fbf1c7}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr));gap:1rem}
.card{background:#3c3836;border:1px solid #504945;border-radius:.5rem;padding:1.25rem}
.card h2{color:#fabd2f;font-size:.95rem;margin-bottom:1rem}
.row{display:flex;justify-content:space-between;gap:1rem;padding:.3rem 0;font-size:.85rem;border-bottom:1px solid #32302f}
.row:last-child{border-bottom:none}
.k{color:#bdae93;flex-shrink:0}
.v{color:#d5c4a1;text-align:right;word-break:break-word}
.v.na{color:#928374}
footer{margin-top:2.5rem;background:#1d2021;border:1px solid #3c3836;border-radius:.5rem;padding:1.25rem;font-size:.85rem;line-height:1.9}
footer .p{color:#928374}
footer .c{color:#83a598}
footer .a{color:#8ec07c}
@media(max-width:480px){body{padding:2rem 1rem}.row{flex-direction:column;gap:.15rem}.v{text-align:left}}
`;

export function landingHTML(g: GeoData): string {
	const cards = sections(g)
		.map(
			({ title, rows }) => `
		<section class="card">
			<h2>${esc(title)}</h2>
			${rows
				.map(
					({ label, value }) =>
						`<div class="row"><span class="k">${esc(label)}</span><span class="v${value ? "" : " na"}">${value ? esc(value) : "—"}</span></div>`,
				)
				.join("\n")}
		</section>`
		)
		.join("\n");

	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<title>ip-detector — what's my IP?</title>
<style>${css}</style>
</head>
<body>
<div class="wrap">
	<div class="tag">ip-detector</div>
	<h1>Your connection, inspected at the edge</h1>
	<div class="ip-box">
		<span class="ip" id="ip">${esc(g.ip ?? "unknown")}</span>
		<button class="btn" id="copy" hidden>Copy</button>
	</div>
	<div class="grid">${cards}</div>
	<footer>
		<div><span class="p">$</span> <span class="c">curl</span> <span class="a">${esc(g.cfRay ? "https://ip-detector.example.com" : "/")}/json</span> <span class="p">— full detail as JSON</span></div>
		<div><span class="p">$</span> <span class="c">curl</span> <span class="a">/headers</span> <span class="p">— raw headers &amp; request.cf</span></div>
	</footer>
</div>
<script>
var b=document.getElementById('copy');if(b){b.hidden=false;b.addEventListener('click',function(){navigator.clipboard.writeText(document.getElementById('ip').textContent).then(function(){b.textContent='Copied!';setTimeout(function(){b.textContent='Copy';},1500);});});}
</script>
</body>
</html>`;
}
