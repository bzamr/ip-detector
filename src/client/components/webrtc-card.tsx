/** WebRTC leak check: runs once on mount, shows exposed IPs + verdict. */

import { useEffect, useState } from "react";

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Field, FieldList } from "@/components/field";
import { probeWebRTC, webrtcVerdict } from "@/lib/dns/webrtc";
import type { WebRtcResult } from "@/types";

export function WebRtcCard({ exitIp }: { exitIp: string | null }) {
	const [result, setResult] = useState<WebRtcResult | null>(null);

	useEffect(() => {
		let alive = true;
		probeWebRTC().then((out) => {
			if (alive) setResult(out);
		});
		return () => {
			alive = false;
		};
	}, []);

	return (
		<Card>
			<CardHeader>
				<CardTitle>WebRTC leak check</CardTitle>
				<CardDescription>
					WebRTC ICE negotiation can reveal IPs beyond your configured proxy via STUN.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<FieldList>
					{!result && <Field label="Gathering ICE candidates" value="…" />}
					{result && !result.supported && (
						<Field label="WebRTC" value="Unavailable or blocked in this browser" />
					)}
					{result?.publicIps.map((ip) => (
						<Field key={ip} label="Public IP exposed" value={ip} />
					))}
					{result?.localIps.map((ip) => (
						<Field key={ip} label="Local IP exposed" value={ip} />
					))}
					{result && result.mdns > 0 && (
						<Field
							label="mDNS candidates"
							value={`${result.mdns} (local IPs hidden by the browser)`}
						/>
					)}
					{result &&
						result.publicIps.length === 0 &&
						result.localIps.length === 0 &&
						result.mdns === 0 &&
						result.supported && (
							<Field label="ICE candidates" value="None gathered — WebRTC appears blocked" />
						)}
				</FieldList>
				{result && <p className="text-xs/relaxed text-muted-foreground">{webrtcVerdict(result, exitIp)}</p>}
			</CardContent>
		</Card>
	);
}
