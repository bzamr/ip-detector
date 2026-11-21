/**
 * Speed verdict engine — grades a completed test and derives the use-case
 * checks. Pure functions, no I/O.
 */

import type { SpeedSummary, SpeedUseCase, SpeedVerdict } from "@/types";

export function computeVerdict({ downMbps }: SpeedSummary): SpeedVerdict {
	const title =
		downMbps >= 100
			? "Excellent — gigabit-class connection"
			: downMbps >= 50
				? "Great — heavy 4K and large transfers"
				: downMbps >= 25
					? "Good — comfortable 4K streaming"
					: downMbps >= 10
						? "Fair — solid HD streaming"
						: downMbps >= 3
							? "Basic — SD streaming only"
							: "Struggling — below broadband speed";
	return {
		title,
		detail: `Sustained ${Math.round(downMbps)} Mbps download; the grade follows the stable-window throughput.`,
		destructive: downMbps < 10,
	};
}

export function useCaseChecks({
	downMbps,
	upMbps,
	pingMs,
	jitterMs,
}: SpeedSummary): SpeedUseCase[] {
	return [
		{ label: "SD video", ok: downMbps >= 3 },
		{ label: "HD video", ok: downMbps >= 8 },
		{ label: "4K video", ok: downMbps >= 25 },
		{ label: "Large transfers", ok: downMbps >= 100 },
		{ label: "Video calls", ok: upMbps >= 2 && pingMs < 100 },
		{ label: "Online gaming", ok: pingMs < 80 && jitterMs < 30 },
	];
}
