/** The DNS resolver leak test: probes, enrichment, results table, verdict. */

import { useState } from "react";

import {
	Alert,
	AlertDescription,
	AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { CopyButton } from "@/components/copy-button";
import { enrichIp } from "@/lib/api";
import { runProbes } from "@/lib/dns/probes";
import { computeVerdict, publicResolverName } from "@/lib/dns/verdict";
import type { ExitData, ProbeMode, ProbeRecord, ResolverRow } from "@/types";

type Phase = "idle" | "probing" | "enriching" | "done" | "error";

const MAX_ENRICH = 8;

export function LeakTestCard({
	exit,
	onRecords,
}: {
	exit: ExitData | null;
	onRecords?: (records: ProbeRecord[]) => void;
}) {
	const [mode, setMode] = useState<ProbeMode>("standard");
	const [phase, setPhase] = useState<Phase>("idle");
	const [progress, setProgress] = useState({ done: 0, total: 0 });
	const [rows, setRows] = useState<ResolverRow[]>([]);
	const [verdict, setVerdict] = useState<string | null>(null);
	const [detail, setDetail] = useState<string | null>(null);
	const [destructive, setDestructive] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const running = phase === "probing" || phase === "enriching";

	const run = () => {
		if (running) return;
		setPhase("probing");
		setError(null);
		setRows([]);
		setVerdict(null);
		setDetail(null);

		runProbes(mode, setProgress)
			.then(async ({ records, okCount }) => {
				if (records.length === 0) {
					setPhase("error");
					setError(
						okCount === 0
							? "No probe responses could be read — an ad blocker, browser privacy feature or network filter is most likely blocking edns.ip-api.com."
							: "Probes ran but no resolver data came back. Try again.",
					);
					return;
				}

				setPhase("enriching");
				const enriched = new Map<string, ResolverRow["info"]>();
				for (const record of records.slice(0, MAX_ENRICH)) {
					try {
						enriched.set(record.ip, await enrichIp(record.ip));
					} catch {
						enriched.set(record.ip, null);
					}
				}

				const resolved: ResolverRow[] = records.map((r) => ({
					...r,
					info: enriched.get(r.ip) ?? null,
				}));
				setRows(resolved);
				onRecords?.(records);

				if (exit) {
					const v = computeVerdict(records, enriched, exit);
					setVerdict(v.title);
					setDetail(v.detail);
					setDestructive(v.destructive);
				} else {
					setVerdict("Resolvers observed");
					setDetail("Your DNS queries traverse the resolvers listed above.");
				}
				setPhase("done");
			})
			.catch(() => {
				setPhase("error");
				setError("Unexpected error while running the test.");
			});
	};

	const snapshot = () =>
		JSON.stringify(
			{
				testedAt: new Date().toISOString(),
				mode,
				exit,
				verdict: verdict ? { title: verdict, detail } : null,
				resolvers: rows.map((r) => ({
					ip: r.ip,
					hits: r.hits,
					geo: r.geo,
					ecs: r.ecs,
					asn: r.info?.asn ?? null,
					org: r.info?.org ?? null,
				})),
			},
			null,
			2,
		);

	const progressLabel =
		phase === "probing"
			? "Probing…"
			: phase === "enriching"
				? "Resolving resolver details…"
				: phase === "done"
					? `Done — ${rows.length} distinct resolver${rows.length === 1 ? "" : "s"} observed`
					: phase === "error"
						? "Failed"
						: "Idle";

	const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

	return (
		<Card>
			<CardHeader>
				<CardTitle>Resolver leak test</CardTitle>
				<CardDescription>
					Each probe follows a redirect to a fresh random subdomain of edns.ip-api.com, forced
					through your system's DNS path; ip-api's authoritative nameserver sees which recursive
					resolver actually asked. Standard fires 9 probes (~5s), Extended 26 (~20s) to catch
					rotating resolver pools.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="flex flex-wrap items-center gap-2">
					<Select
						value={mode}
						onValueChange={(value) => {
							if (value !== null) setMode(value as ProbeMode);
						}}
						disabled={running}
					>
						<SelectTrigger className="w-40">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="standard">Standard · ~5s</SelectItem>
							<SelectItem value="extended">Extended · ~20s</SelectItem>
						</SelectContent>
					</Select>
					<Button onClick={run} disabled={running}>
						{running ? "Testing…" : "Start test"}
					</Button>
					<CopyButton text={snapshot} label="Copy JSON" />
				</div>

				<Progress value={percent}>
					<ProgressLabel>{progressLabel}</ProgressLabel>
					<ProgressValue>
						{() => `${progress.done} / ${progress.total} probes`}
					</ProgressValue>
				</Progress>

				{error && (
					<Alert variant="destructive">
						<AlertTitle>Detection unavailable</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}

				{rows.length > 0 && (
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Resolver</TableHead>
								<TableHead>Organization</TableHead>
								<TableHead>Location</TableHead>
								<TableHead className="text-right">Hits</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map((row) => (
								<ResolverTableRow key={row.ip} row={row} />
							))}
						</TableBody>
					</Table>
				)}

				{verdict && (
					<Alert variant={destructive ? "destructive" : "default"}>
						<AlertTitle>{verdict}</AlertTitle>
						<AlertDescription>{detail}</AlertDescription>
					</Alert>
				)}
			</CardContent>
		</Card>
	);
}

function ResolverTableRow({ row }: { row: ResolverRow }) {
	const org = row.info?.org ?? row.geo ?? "unknown";
	const loc = row.info?.country
		? row.info.city
			? `${row.info.city}, ${row.info.country}`
			: row.info.country
		: null;
	const publicName = publicResolverName(row.ip);

	return (
		<TableRow>
			<TableCell className="break-all whitespace-normal">
				<span className="text-foreground">{row.ip}</span>
				{row.info?.asn != null && (
					<span className="text-muted-foreground"> AS{row.info.asn}</span>
				)}
			</TableCell>
			<TableCell className="whitespace-normal">
				<span className="inline-flex items-center gap-1.5">
					{org}
					{publicName && <Badge variant="secondary">{publicName}</Badge>}
				</span>
			</TableCell>
			<TableCell className="text-muted-foreground">{loc ?? row.geo ?? "—"}</TableCell>
			<TableCell className="text-right text-muted-foreground">×{row.hits}</TableCell>
		</TableRow>
	);
}
