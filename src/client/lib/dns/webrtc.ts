/** WebRTC ICE probe: what IPs does the browser expose via STUN? */

import type { WebRtcResult } from "@/types";

const STUN_SERVERS = [
	"stun:stun.l.google.com:19302",
	"stun:stun1.l.google.com:19302",
	"stun:stun2.l.google.com:19302",
];

const GATHER_TIMEOUT_MS = 6_000;

function classifyCandidate(
	candidate: string,
	out: { publicIps: string[]; localIps: string[]; mdns: number },
): void {
	const parts = candidate.split(" ");
	if (parts.length < 8) return;
	const [addr, typ] = [parts[4], parts[7]];
	if (!addr) return;
	if (/\.local$/i.test(addr)) {
		out.mdns++;
		return;
	}
	if (typ === "srflx" || typ === "prflx" || typ === "relay") {
		if (!out.publicIps.includes(addr)) out.publicIps.push(addr);
	} else if (typ === "host") {
		if (!out.localIps.includes(addr)) out.localIps.push(addr);
	}
}

export function probeWebRTC(): Promise<WebRtcResult> {
	return new Promise((resolve) => {
		const out: WebRtcResult = { supported: true, publicIps: [], localIps: [], mdns: 0 };
		let pc: RTCPeerConnection;
		try {
			pc = new RTCPeerConnection({ iceServers: [{ urls: STUN_SERVERS }] });
		} catch {
			out.supported = false;
			resolve(out);
			return;
		}

		let settled = false;
		const done = () => {
			if (settled) return;
			settled = true;
			try {
				pc.close();
			} catch {
				// already closed
			}
			resolve(out);
		};

		pc.onicecandidate = (ev) => {
			if (!ev.candidate) {
				done();
				return;
			}
			classifyCandidate(ev.candidate.candidate, out);
		};
		pc.createDataChannel("probe");
		pc.createOffer()
			.then((offer) => pc.setLocalDescription(offer))
			.catch(() => {
				out.supported = false;
				done();
			});
		setTimeout(done, GATHER_TIMEOUT_MS);
	});
}

export function webrtcVerdict(out: WebRtcResult, exitIp: string | null): string {
	if (!out.supported) return "No WebRTC exposure to check.";
	if (out.publicIps.length > 0) {
		if (exitIp && out.publicIps.includes(exitIp)) {
			return "WebRTC exposes your exit IP — consistent with the rest of your traffic, no extra leak.";
		}
		return `WebRTC exposes ${out.publicIps.join(", ")}${exitIp
			? ` — differs from your exit IP ${exitIp}; sites can observe it even through a proxy.`
			: "."}`;
	}
	if (out.mdns > 0 && out.localIps.length === 0) {
		return "Only mDNS candidates — browser privacy protections are active, no IP leak.";
	}
	return "No public IP exposed via STUN. Local candidates may still sketch your LAN topology.";
}
