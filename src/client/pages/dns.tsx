import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CurlFooter } from "@/components/curl-footer";
import { Field, FieldList } from "@/components/field";
import { LeakTestCard } from "@/components/leak-test";
import { LookupCard } from "@/components/lookup-card";
import { WebRtcCard } from "@/components/webrtc-card";
import { useGeo } from "@/hooks/use-geo";
import { getPtr } from "@/lib/api";
import { flag } from "@/lib/format";
import type { ProbeRecord, PtrResponse } from "@/types";

export function DnsPage() {
	const { loading, geo } = useGeo();
	const [probeRecords, setProbeRecords] = useState<ProbeRecord[] | null>(null);
	const origin = location.origin;

	return (
		<div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-12 max-[480px]:px-4 max-[480px]:py-8">
			<header className="flex items-baseline justify-between gap-4">
				<div className="text-[0.8rem] tracking-[0.18em] text-muted-foreground">ip-detector</div>
				<Button variant="ghost" size="sm" render={<a href="/" />}>
					← back to IP overview
				</Button>
			</header>

			<h1 className="mb-2 text-2xl font-semibold">DNS leak test</h1>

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

			<LeakTestCard
				exit={
					geo
						? {
								ip: geo.ip,
								asn: geo.network.asn,
								org: geo.network.asOrganization,
								country: geo.geo.country,
							}
						: null
				}
				onRecords={setProbeRecords}
			/>

			<EcsCard records={probeRecords} />

			<WebRtcCard exitIp={geo?.ip ?? null} />

			<LookupCard />

			<PtrCard />

			<CurlFooter
				origin={origin}
				lines={[
					{ path: "/dns/api/lookup?name=example.com&type=A", desc: "DNS records via DoH" },
					{ path: "/dns/api/enrich?ip=1.1.1.1", desc: "ASN & org for any IP" },
				]}
			/>
		</div>
	);
}

function EcsCard({ records }: { records: ProbeRecord[] | null }) {
	const anyEcs = (records ?? []).some((r) => r.ecs);

	return (
		<Card>
			<CardHeader>
				<CardTitle>ECS &amp; secure DNS</CardTitle>
				<CardDescription>
					EDNS Client Subnet (ECS) shows whether your resolver forwards a subnet identifying your
					network to authoritative servers.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<FieldList>
					{(records ?? []).length === 0 && (
						<Field label="EDNS Client Subnet" value="Run the leak test to check" />
					)}
					{(records ?? []).map((r) =>
						r.ecs ? <Field key={r.ip} label={`ECS via ${r.ip}`} value={r.ecs} /> : null,
					)}
					{records && (
						<Field
							label="Subnet disclosed to authoritative servers"
							value={
								anyEcs
									? "Yes — see the rows above"
									: "No ECS observed — your resolver did not forward your subnet"
							}
						/>
					)}
				</FieldList>
			</CardContent>
		</Card>
	);
}

function PtrCard() {
	const [ptr, setPtr] = useState<PtrResponse | null>(null);

	useEffect(() => {
		let alive = true;
		getPtr()
			.then((r) => alive && setPtr(r))
			.catch(() => {});
		return () => {
			alive = false;
		};
	}, []);

	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Your IP</CardTitle>
				<CardDescription>Reverse DNS for the address you're connecting from.</CardDescription>
			</CardHeader>
			<CardContent>
				<FieldList>
					<Field
						label="Reverse DNS (PTR)"
						value={ptr ? (ptr.ptr?.length ? ptr.ptr.join(", ") : null) : "Resolving…"}
					/>
				</FieldList>
			</CardContent>
		</Card>
	);
}
