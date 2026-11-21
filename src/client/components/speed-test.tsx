/** The speed test card: latency probes, parallel-stream throughput, verdict, history. */

import { useRef, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { Field, FieldList } from "@/components/field";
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
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { fmtMbps, relativeTime } from "@/lib/format";
import { runDownloadTest, runLatencyProbes, runUploadTest } from "@/lib/speed/probes";
import { computeVerdict, useCaseChecks } from "@/lib/speed/verdict";
import type {
	LatencyProgress,
	SpeedHistoryEntry,
	SpeedPhase,
	SpeedSummary,
	ThroughputProgress,
} from "@/types";

type Result = SpeedSummary & { peakDownMbps: number; peakUpMbps: number };

const HISTORY_KEY = "ipd.speedtest.history.v1";
const HISTORY_MAX = 10;

function loadHistory(): SpeedHistoryEntry[] {
	try {
		const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
		return Array.isArray(parsed) ? (parsed as SpeedHistoryEntry[]) : [];
	} catch {
		return [];
	}
}

const round2 = (v: number) => Math.round(v * 100) / 100;

const isAbort = (err: unknown) => (err as { name?: string } | null)?.name === "AbortError";

export function SpeedTestCard({ colo }: { colo: string | null }) {
	const [phase, setPhase] = useState<SpeedPhase>("idle");
	const [stopped, setStopped] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [latency, setLatency] = useState<LatencyProgress | null>(null);
	const [down, setDown] = useState<ThroughputProgress | null>(null);
	const [up, setUp] = useState<ThroughputProgress | null>(null);
	const [result, setResult] = useState<Result | null>(null);
	const [history, setHistory] = useState<SpeedHistoryEntry[]>(loadHistory);
	const abortRef = useRef<AbortController | null>(null);

	const running = phase === "latency" || phase === "download" || phase === "upload";
	const verdict = result ? computeVerdict(result) : null;

	const stop = () => {
		setPhase("idle");
		setStopped(true);
	};

	const runTest = async (signal: AbortSignal) => {
		try {
			const lat = await runLatencyProbes({ signal, onProgress: setLatency });
			if (signal.aborted) return stop();

			setPhase("download");
			const dl = await runDownloadTest({ signal, onProgress: setDown });
			if (signal.aborted) return stop();
			if (!dl) throw new Error("Download measurement produced no data.");

			setPhase("upload");
			const ul = await runUploadTest({ signal, seedMbps: dl.mbps, onProgress: setUp });
			if (signal.aborted) return stop();
			if (!ul) throw new Error("Upload measurement produced no data.");

			const summary: Result = {
				downMbps: dl.mbps,
				upMbps: ul.mbps,
				pingMs: lat.pingMs,
				jitterMs: lat.jitterMs,
				peakDownMbps: down?.peakMbps ?? dl.mbps,
				peakUpMbps: up?.peakMbps ?? ul.mbps,
			};
			setResult(summary);
			setPhase("done");

			const entry: SpeedHistoryEntry = {
				ts: Date.now(),
				downMbps: round2(summary.downMbps),
				upMbps: round2(summary.upMbps),
				pingMs: round2(summary.pingMs),
				jitterMs: round2(summary.jitterMs),
			};
			const next = [entry, ...history].slice(0, HISTORY_MAX);
			setHistory(next);
			try {
				localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
			} catch {}
		} catch (err) {
			if (signal.aborted || isAbort(err)) return stop();
			setPhase("error");
			setError(err instanceof Error && err.message ? err.message : "Network error during the test.");
		}
	};

	const run = () => {
		if (running) {
			abortRef.current?.abort();
			return;
		}
		const controller = new AbortController();
		abortRef.current = controller;
		setPhase("latency");
		setStopped(false);
		setError(null);
		setResult(null);
		setLatency(null);
		setDown(null);
		setUp(null);
		void runTest(controller.signal);
	};

	const snapshot = () =>
		JSON.stringify(
			result
				? {
						testedAt: new Date().toISOString(),
						colo,
						downMbps: round2(result.downMbps),
						upMbps: round2(result.upMbps),
						pingMs: round2(result.pingMs),
						jitterMs: round2(result.jitterMs),
						peak: {
							downMbps: round2(result.peakDownMbps),
							upMbps: round2(result.peakUpMbps),
						},
						useCases: useCaseChecks(result),
					}
				: {},
			null,
			2,
		);

	const clearHistory = () => {
		try {
			localStorage.removeItem(HISTORY_KEY);
		} catch {}
		setHistory([]);
	};

	const percent =
		phase === "latency" && latency
			? Math.round((latency.done / latency.total) * 100)
			: phase === "download" && down
				? Math.round((down.doneMs / down.totalMs) * 100)
				: phase === "upload" && up
					? Math.round((up.doneMs / up.totalMs) * 100)
					: phase === "done"
						? 100
						: 0;

	const progressLabel =
		phase === "latency"
			? "Measuring latency…"
			: phase === "download"
				? "Measuring download — one warm-up stream, then six in parallel…"
				: phase === "upload"
					? "Measuring upload — one warm-up stream, then six in parallel…"
					: phase === "done"
						? "Done"
						: phase === "error"
							? "Failed"
							: stopped
								? "Stopped."
								: "Ready — the test runs about 25 seconds.";

	const progressValue =
		phase === "latency"
			? () =>
					latency?.pingMs != null
						? `${fmtMbps(latency.pingMs)} ms min · ${latency.done}/${latency.total}`
						: `${latency?.done ?? 0}/${latency?.total ?? 0}`
			: phase === "download"
				? () => (down ? `${fmtMbps(down.mbps)} Mbps` : "—")
				: phase === "upload"
					? () => (up ? `${fmtMbps(up.mbps)} Mbps` : "—")
					: () => "";

	return (
		<Card>
			<CardHeader>
				<CardTitle>Speed test</CardTitle>
				<CardDescription>
					Measured from the {colo ?? "nearest"} edge: latency probes, then 10 s each direction
					with six parallel streams — the final figure excludes the warm-up. Fast lines move up
					to ~2 GB per run.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="flex flex-wrap items-center gap-2">
					<Button onClick={run}>
					{running ? "Stop" : stopped || result || phase === "error" ? "Run again" : "Start"}
				</Button>
					{result && <CopyButton text={snapshot} label="Copy JSON" size="sm" />}
				</div>

				<Progress value={percent}>
					<ProgressLabel>{progressLabel}</ProgressLabel>
					<ProgressValue>{progressValue}</ProgressValue>
				</Progress>

				{error && (
					<Alert variant="destructive">
						<AlertTitle>Test failed</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}

				{result && (
					<FieldList>
						<Field
							label="Download"
							value={`${fmtMbps(result.downMbps)} Mbps · ${(result.downMbps / 8).toFixed(1)} MB/s`}
						/>
						<Field
							label="Upload"
							value={`${fmtMbps(result.upMbps)} Mbps · ${(result.upMbps / 8).toFixed(1)} MB/s`}
						/>
						<Field
							label="Peak"
							value={`${fmtMbps(result.peakDownMbps)} Mbps down · ${fmtMbps(result.peakUpMbps)} Mbps up`}
						/>
						<Field label="Ping" value={`${fmtMbps(result.pingMs)} ms`} />
						<Field label="Jitter" value={`${fmtMbps(result.jitterMs)} ms`} />
					</FieldList>
				)}

				{result && (
					<div className="flex flex-wrap gap-1.5">
						{useCaseChecks(result).map((u) => (
							<Badge key={u.label} variant={u.ok ? "secondary" : "destructive"}>
								{u.ok ? "✓" : "✗"} {u.label}
							</Badge>
						))}
					</div>
				)}

				{verdict && (
					<Alert variant={verdict.destructive ? "destructive" : "default"}>
						<AlertTitle>{verdict.title}</AlertTitle>
						<AlertDescription>{verdict.detail}</AlertDescription>
					</Alert>
				)}

				{history.length > 0 && (
					<div>
						<div className="mb-2 flex items-center justify-between">
							<h3 className="text-sm font-medium">Recent runs</h3>
							<Button variant="ghost" size="sm" onClick={clearHistory}>
								Clear
							</Button>
						</div>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>When</TableHead>
									<TableHead className="text-right">Down</TableHead>
									<TableHead className="text-right">Up</TableHead>
									<TableHead className="text-right">Ping</TableHead>
									<TableHead className="text-right">Jitter</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{history.map((e) => (
									<TableRow key={e.ts}>
										<TableCell>{relativeTime(e.ts)}</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{fmtMbps(e.downMbps)}
										</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{fmtMbps(e.upMbps)}
										</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{fmtMbps(e.pingMs)}
										</TableCell>
										<TableCell className="text-right text-muted-foreground">
											{fmtMbps(e.jitterMs)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CardContent>
		</Card>
	);
}
