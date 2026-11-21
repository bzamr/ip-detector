import type { GeoData } from "../geo";
import { raw } from "hono/html";
import tw from "./app.css?inline";
import clientSrc from "./speedtest-client.js?raw";

const Chip = ({ id, label }: { id: string; label: string }) => (
	<span
		id={id}
		class="rounded-xs border border-frame px-2.5 py-1 text-[0.7rem] uppercase tracking-[0.16em] text-key"
	>
		{label}
	</span>
);

const Metric = ({
	id,
	title,
	unit,
	sub,
}: {
	id: string;
	title: string;
	unit: string;
	sub?: string;
}) => (
	<section class="min-w-0 rounded-xs border border-frame bg-panel p-4">
		<h2 class="text-[0.75rem] font-semibold uppercase tracking-[0.14em] text-telemetry">{title}</h2>
		<p class="mt-2 flex items-baseline gap-1.5">
			<span id={id} class="text-[1.6rem] font-bold leading-none text-signal">
				—
			</span>
			<span class="text-[0.7rem] text-key">{unit}</span>
		</p>
		{sub ? <p id={sub} class="mt-1 min-h-[1rem] text-[0.7rem] text-dead"></p> : null}
	</section>
);

export const SpeedTest = ({ g, origin }: { g: GeoData; origin: string }) => (
	<>
		{raw("<!doctype html>")}
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				<meta name="color-scheme" content="dark" />
				<meta name="theme-color" content="#0f3040" />
				<link rel="icon" href="data:," />
				<title>ip-detector — speed test</title>
				<style>{raw(tw)}</style>
			</head>
			<body class="min-h-screen bg-bg px-6 py-12 font-mono text-fg max-[480px]:px-4 max-[480px]:py-8">
				<div class="mx-auto max-w-5xl">
					<div class="flex items-center justify-between text-[0.8rem] tracking-[0.18em] text-telemetry">
						<span>ip-detector</span>
						<a href="/" class="text-key transition-colors duration-150 hover:text-signal">
							← ip details
						</a>
					</div>
					<h1 class="mt-2 mb-2 text-2xl font-semibold">Speed test</h1>
					<p class="mb-8 text-[0.85rem] text-key">
						Measured from the{" "}
						<span id="colo" class="text-telemetry">
							{g.network.colo ?? "unknown"}
						</span>{" "}
						edge · your IP{" "}
						<span class="break-all text-telemetry">{g.ip ?? "unknown"}</span>
					</p>

					<section class="mb-4 rounded-xs border border-frame-hi bg-panel-hi px-6 py-8 shadow-glow-box">
						<div class="mb-6 flex flex-wrap justify-center gap-2">
							<Chip id="chip-ping" label="ping" />
							<Chip id="chip-down" label="download" />
							<Chip id="chip-up" label="upload" />
						</div>
						<canvas
							id="gauge"
							role="img"
							aria-label="Speed gauge"
							class="mx-auto block aspect-square w-[min(22rem,86vw)]"
						></canvas>
						<div class="mt-6 flex flex-col items-center gap-2">
							<button
								id="go"
								class="cursor-pointer rounded-xs border border-frame-max bg-transparent px-6 py-2 text-[0.95rem] font-semibold text-signal shadow-glow-btn touch-manipulation transition-[background-color,box-shadow] duration-150 hover:bg-signal/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-telemetry"
							>
								Start
							</button>
							<p id="status" aria-live="polite" class="text-[0.8rem] text-key">
								Ready — the test runs about 25 seconds.
							</p>
							<p class="text-[0.7rem] text-dead">Six parallel connections; fast lines move up to ~2 GB per run.</p>
						</div>
					</section>

					<div class="mb-4 grid grid-cols-2 gap-3 max-[480px]:gap-2 sm:grid-cols-4">
						<Metric id="r-down" sub="r-down-mb" title="Download" unit="Mbps" />
						<Metric id="r-up" sub="r-up-mb" title="Upload" unit="Mbps" />
						<Metric id="r-ping" title="Ping" unit="ms" />
						<Metric id="r-jitter" title="Jitter" unit="ms" />
					</div>

					<section class="mb-4 rounded-xs border border-frame bg-panel p-5">
						<h2 class="mb-3 text-[0.95rem] font-semibold text-telemetry">Live throughput</h2>
						<canvas id="graph" role="img" aria-label="Throughput over time" class="block h-28 w-full"></canvas>
					</section>

					<section id="results" hidden class="mb-4 rounded-xs border border-frame bg-panel p-5">
						<h2 class="text-[0.95rem] font-semibold text-telemetry">Verdict</h2>
						<p id="verdict" class="mt-2 text-[0.95rem] text-signal"></p>
						<ul id="usecases" class="mt-3 grid gap-1.5 text-[0.85rem] sm:grid-cols-2"></ul>
						<button
							id="share"
							hidden
							class="mt-4 cursor-pointer rounded-xs border border-frame-max bg-transparent px-4 py-1.5 text-[0.85rem] text-signal touch-manipulation transition-[background-color,box-shadow] duration-150 hover:bg-signal/10 hover:shadow-glow-btn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-telemetry"
						>
							Copy results
						</button>
					</section>

					<section id="history" hidden class="mb-4 rounded-xs border border-frame bg-panel p-5">
						<div class="mb-3 flex items-center justify-between">
							<h2 class="text-[0.95rem] font-semibold text-telemetry">Recent runs</h2>
							<button
								id="history-clear"
								class="cursor-pointer rounded-xs border border-frame bg-transparent px-3 py-1 text-[0.75rem] text-key touch-manipulation transition-colors duration-150 hover:border-frame-max hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-telemetry"
							>
								Clear
							</button>
						</div>
						<table class="w-full text-[0.85rem]">
							<thead>
								<tr class="text-[0.7rem] uppercase tracking-[0.14em] text-key">
									<th class="py-1.5 text-left font-medium">When</th>
									<th class="py-1.5 text-right font-medium">Down</th>
									<th class="py-1.5 text-right font-medium">Up</th>
									<th class="py-1.5 text-right font-medium">Ping</th>
									<th class="py-1.5 text-right font-medium">Jitter</th>
								</tr>
							</thead>
							<tbody id="history-body"></tbody>
						</table>
					</section>

					<footer class="mt-8 rounded-xs border border-frame-api bg-panel-api p-5 text-[0.85rem] leading-[1.9]">
						<div>
							<span class="text-key">$</span> <span class="text-hot">curl</span>{" "}
							<span class="text-key">{'-o /dev/null -w "%{speed_download}"'}</span>{" "}
							<span class="text-telemetry">{origin}/speedtest/download?bytes=50000000</span>{" "}
							<span class="text-key">— stream 50 MB, print B/s</span>
						</div>
						<div>
							<span class="text-key">$</span> <span class="text-hot">curl</span>{" "}
							<span class="text-key">--data-binary @somefile</span>{" "}
							<span class="text-telemetry">{origin}/speedtest/upload</span>{" "}
							<span class="text-key">— counts received bytes</span>
						</div>
					</footer>
				</div>
				<script>{raw(clientSrc)}</script>
			</body>
		</html>
	</>
);
