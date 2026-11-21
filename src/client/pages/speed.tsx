import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CurlFooter } from "@/components/curl-footer";
import { SpeedTestCard } from "@/components/speed-test";
import { useGeo } from "@/hooks/use-geo";
import { flag } from "@/lib/format";

export function SpeedPage() {
	const { loading, geo } = useGeo();
	const origin = location.origin;

	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-12 max-[480px]:px-4 max-[480px]:py-8">
			<header className="flex items-baseline justify-between gap-4">
				<div className="text-[0.8rem] tracking-[0.18em] text-muted-foreground">ip-detector</div>
				<Button variant="ghost" size="sm" render={<a href="/" />}>
					← back to IP overview
				</Button>
			</header>

			<h1 className="mb-2 text-2xl font-semibold">Speed test</h1>

			<Card size="sm">
				<CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2">
					<div>
						<div className="text-[0.75rem] text-muted-foreground">Your exit IP</div>
						{loading ? (
							<Skeleton className="mt-1 h-7 w-56" />
						) : (
							<div className="text-[clamp(1.1rem,4vw,1.8rem)] font-bold break-all">
								{geo?.ip ?? "unknown"}
							</div>
						)}
					</div>
					{geo && (
						<div className="text-xs text-muted-foreground">
							{geo.network.asn !== null ? `AS${geo.network.asn}` : null}
							{geo.network.asOrganization ? ` — ${geo.network.asOrganization}` : null}
							{geo.geo.country ? ` · ${geo.geo.country} ${flag(geo.geo.country)}` : null}
						</div>
					)}
				</CardContent>
			</Card>

			<SpeedTestCard colo={geo?.network.colo ?? null} />

			<CurlFooter
				origin={origin}
				lines={[
					{ path: "/speed/api/latency", desc: "minimal latency probe" },
					{
						path: "/speed/api/download?bytes=50000000",
						desc: 'stream 50 MB (try -o /dev/null -w "%{speed_download}")',
					},
				]}
			/>
		</div>
	);
}
