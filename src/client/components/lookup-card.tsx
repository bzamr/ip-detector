/** DNS record lookup for any domain, via the worker's DoH proxy. */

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
import { Input } from "@/components/ui/input";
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
import { lookup } from "@/lib/api";
import { RCODES, TYPE_NAMES } from "@/lib/format";
import type { DohResponse } from "@/types";

const RECORD_TYPES = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "SOA", "CAA", "DS", "DNSKEY"];

export function LookupCard() {
	const [name, setName] = useState("");
	const [type, setType] = useState("A");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [answer, setAnswer] = useState<DohResponse | null>(null);

	const submit = (e: React.FormEvent) => {
		e.preventDefault();
		const q = name.trim().toLowerCase();
		if (!q || busy) return;
		setBusy(true);
		setError(null);
		lookup(q, type)
			.then(setAnswer)
			.catch((err: unknown) => {
				setAnswer(null);
				setError(err instanceof Error ? err.message : String(err));
			})
			.finally(() => setBusy(false));
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>DNS lookup</CardTitle>
				<CardDescription>
					Records for any domain, resolved by the worker through Cloudflare DoH.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<form onSubmit={submit} className="flex flex-wrap items-center gap-2">
					<Input
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder="example.com"
						autoComplete="off"
						spellCheck={false}
						className="min-w-0 flex-1"
					/>
					<Select
						value={type}
						onValueChange={(value) => {
							if (value !== null) setType(value);
						}}
						disabled={busy}
					>
						<SelectTrigger className="w-24" aria-label="Record type">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{RECORD_TYPES.map((t) => (
								<SelectItem key={t} value={t}>
									{t}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button type="submit" disabled={busy || !name.trim()}>
						{busy ? "Looking up…" : "Lookup"}
					</Button>
				</form>

				{error && (
					<Alert variant="destructive">
						<AlertTitle>Lookup failed</AlertTitle>
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}

				{answer && (
					<div className="space-y-3">
						<div className="flex items-center gap-2 text-xs">
							<span className="text-muted-foreground">Status</span>
							<Badge variant="outline">{RCODES[answer.Status] ?? `rcode ${answer.Status}`}</Badge>
							{answer.AD && <Badge variant="secondary">DNSSEC validated</Badge>}
						</div>
						{(answer.Answer?.length ?? 0) > 0 ? (
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Name · Type · TTL</TableHead>
										<TableHead>Data</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{answer.Answer?.map((r, i) => (
										<TableRow key={`${r.name}-${r.type}-${i}`}>
											<TableCell className="text-muted-foreground">
												{r.name} · {TYPE_NAMES[r.type] ?? r.type} · TTL {r.TTL}
											</TableCell>
											<TableCell className="break-all whitespace-normal text-foreground">
												{r.data}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						) : (
							<p className="text-xs text-muted-foreground">
								No records of type {type}.
							</p>
						)}
					</div>
				)}
			</CardContent>
		</Card>
	);
}
