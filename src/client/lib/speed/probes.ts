/**
 * Speed measurement engine.
 *
 * Protocol (endpoints in src/index.tsx, payload helpers in src/speed/payload.ts):
 *   GET  /speed/api/latency    minimal JSON — timed by the client for ping/jitter
 *   GET  /speed/api/download   streams the requested byte count of random data
 *   POST /speed/api/upload     counts and discards the request body
 *
 * Throughput phases run for a fixed window: one stream warms the connection
 * for RAMP_MS, then `streams` run in parallel until the deadline. Every
 * SAMPLE_MS the byte counters are diffed into an instantaneous rate, EMA-
 * smoothed for the live readout. The final figure counts only post-ramp
 * bytes, falling back to the second half of the window on links with a slow
 * start so it reflects the sustained rate.
 *
 * Framework-free: pure typed TS over fetch + Web streams — directly
 * runnable/testable with bun. Every phase takes an AbortSignal; aborting
 * resolves it with `null` instead of a result.
 */

import type {
	LatencyProgress,
	LatencyResult,
	ThroughputProgress,
	ThroughputResult,
} from "@/types";

export const PING_SAMPLES = 12;
export const TEST_SECONDS = 10;
export const RAMP_MS = 1_500;
export const SAMPLE_MS = 200;
export const STREAMS = 6;

// Per-stream download request size — matches the server's MAX_BYTES ceiling
// (src/speed/payload.ts); anything larger is rejected with 400, not clamped.
const DOWNLOAD_BYTES = 1_000_000_000;

// Upload POSTs are sized to ~1.25 s of the estimated throughput
// (1 Mbps = 125 000 B/s → 156 250 bytes per Mbps) so even slow links
// complete requests inside the window.
const UPLOAD_WINDOW_BYTES_PER_MBPS = 156_250;
export const UPLOAD_MIN = 256 * 1024;
export const UPLOAD_MAX = 32 * 1024 * 1024;

function throwIfAborted(signal?: AbortSignal): void {
	if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
}

function isAbortError(err: unknown): boolean {
	return (err as { name?: string } | null)?.name === "AbortError";
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A controller aborted in step with the caller's signal. */
function linkedController(external?: AbortSignal): AbortController {
	const controller = new AbortController();
	if (external) {
		if (external.aborted) controller.abort();
		else external.addEventListener("abort", () => controller.abort(), { once: true });
	}
	return controller;
}

// ---- latency --------------------------------------------------------------

export interface LatencyOptions {
	count?: number;
	signal?: AbortSignal;
	onProgress?: (progress: LatencyProgress) => void;
}

async function timedProbe(signal?: AbortSignal): Promise<number> {
	const t0 = performance.now();
	const res = await fetch("/speed/api/latency", { cache: "no-store", signal });
	if (!res.ok) throw new Error(`latency endpoint returned ${res.status}`);
	await res.arrayBuffer();
	return performance.now() - t0;
}

function meanAbsDelta(values: number[]): number {
	let sum = 0;
	for (let i = 1; i < values.length; i++) sum += Math.abs(values[i] - values[i - 1]);
	return sum / (values.length - 1);
}

/**
 * Fires one warm-up probe (absorbs connection setup), then `count` timed
 * probes. Ping is the minimum, jitter the mean absolute difference between
 * neighbouring samples. Progress reports the running min/jitter.
 */
export async function runLatencyProbes(options: LatencyOptions = {}): Promise<LatencyResult> {
	const count = options.count ?? PING_SAMPLES;
	const signal = options.signal;
	throwIfAborted(signal);

	await timedProbe(signal); // warm-up

	const pings: number[] = [];
	for (let i = 0; i < count; i++) {
		const ms = await timedProbe(signal);
		throwIfAborted(signal);
		pings.push(ms);
		options.onProgress?.({
			done: pings.length,
			total: count,
			pingMs: Math.min(...pings),
			jitterMs: pings.length > 1 ? meanAbsDelta(pings) : null,
		});
	}

	return { pingMs: Math.min(...pings), jitterMs: meanAbsDelta(pings), samples: pings.length };
}

// ---- throughput -----------------------------------------------------------

export interface ThroughputOptions {
	seconds?: number;
	streams?: number;
	signal?: AbortSignal;
	/** Upload only: initial payload-size estimate from the download figure. */
	seedMbps?: number;
	onProgress?: (progress: ThroughputProgress) => void;
}

interface PhaseMeta {
	bytes: number;
	stableBytes: number;
	stableOn: boolean;
}

async function runPhase(
	options: ThroughputOptions,
	unit: (meta: PhaseMeta, signal: AbortSignal) => Promise<void>,
	adapt?: (estMbps: number) => void,
): Promise<ThroughputResult | null> {
	const totalMs = (options.seconds ?? TEST_SECONDS) * 1000;
	const streamCount = options.streams ?? STREAMS;
	const external = options.signal;
	throwIfAborted(external);
	const controller = linkedController(external);
	const signal = controller.signal;

	const meta: PhaseMeta = { bytes: 0, stableBytes: 0, stableOn: false };
	const done = { value: false };
	let failure: unknown = null;

	// Errors are captured, not rethrown, so no stream promise ever rejects
	// unhandled; runPhase rethrows the first failure after the streams settle.
	const stream = async (): Promise<void> => {
		while (!signal.aborted && !done.value) {
			try {
				await unit(meta, signal);
			} catch (err) {
				if (isAbortError(err)) break; // deadline or caller abort — normal exit
				done.value = true;
				controller.abort();
				failure ??= err;
				break;
			}
		}
	};

	const streams: Array<Promise<void>> = [stream()];

	const startT = performance.now();
	// ramp: the single stream warms the connection and gauges the link
	while (performance.now() - startT < RAMP_MS && !signal.aborted && !done.value) {
		await sleep(100);
	}
	if (signal.aborted || done.value) {
		// caller abort → null; stream failure during ramp → surface the error
		controller.abort();
		await Promise.allSettled(streams);
		if (failure !== null) throw failure;
		return null;
	}

	meta.stableOn = true;
	const stableStart = performance.now();
	for (let i = 1; i < streamCount; i++) streams.push(stream());

	const deadline = startT + totalMs;
	const stableMs = Math.max(totalMs - RAMP_MS, 1000);
	let lastT = performance.now();
	let lastB = meta.bytes;
	let ema = 0;
	let est = 0;
	let peak = 0;
	let midBytes: number | null = null;
	let midT: number | null = null;

	while (!signal.aborted && !done.value && performance.now() < deadline) {
		await sleep(SAMPLE_MS);
		const now = performance.now();
		const inst = ((meta.bytes - lastB) * 8) / ((now - lastT) * 1000); // Mbps
		lastB = meta.bytes;
		lastT = now;
		if (midBytes === null && now - stableStart >= stableMs / 2) {
			midBytes = meta.stableBytes;
			midT = now;
		}
		if (inst > 0) {
			ema = ema ? ema * 0.55 + inst * 0.45 : inst;
			est = est ? est * 0.6 + inst * 0.4 : inst;
			if (ema > peak) peak = ema;
			options.onProgress?.({ mbps: ema, peakMbps: peak, doneMs: now - startT, totalMs });
			adapt?.(est);
		}
	}

	done.value = true;
	controller.abort(); // stop in-flight requests; streams see AbortError and exit
	await Promise.allSettled(streams);

	if (failure !== null) throw failure;
	if (external?.aborted) return null;

	// final figure over the stable window; on slow-start links fall back to
	// the second half so the reported speed is the sustained rate
	let ms = stableMs;
	let bytes = meta.stableBytes;
	if (midBytes !== null && midT !== null && deadline - midT >= 3000) {
		ms = deadline - midT;
		bytes = meta.stableBytes - midBytes;
	}
	return { mbps: (bytes * 8) / (ms * 1000), bytes: meta.stableBytes, seconds: ms / 1000 };
}

export async function runDownloadTest(
	options: ThroughputOptions = {},
): Promise<ThroughputResult | null> {
	return runPhase(options, async (meta, signal) => {
		const res = await fetch(`/speed/api/download?bytes=${DOWNLOAD_BYTES}`, {
			cache: "no-store",
			signal,
		});
		if (!res.ok) throw new Error(`download endpoint returned ${res.status}`);
		if (!res.body) throw new Error("download response had no body");
		const reader = res.body.getReader();
		for (;;) {
			const { done: chunkDone, value } = await reader.read();
			if (chunkDone) break;
			meta.bytes += value.byteLength;
			if (meta.stableOn) meta.stableBytes += value.byteLength;
		}
	});
}

// One random buffer per test; every POST reuses a Blob view of it, cached
// per size (sizes shift as the estimate settles).
function makePayloadFactory(): (n: number) => Blob {
	const buf = new Uint8Array(UPLOAD_MAX);
	for (let off = 0; off < buf.length; off += 65536) {
		crypto.getRandomValues(buf.subarray(off, off + 65536));
	}
	let cache: Record<number, Blob> = {};
	return (n) => {
		let blob = cache[n];
		if (!blob) {
			if (Object.keys(cache).length >= 4) cache = {};
			blob = cache[n] = new Blob([buf.subarray(0, n)], { type: "application/octet-stream" });
		}
		return blob;
	};
}

const clampChunk = (n: number) => Math.max(UPLOAD_MIN, Math.min(UPLOAD_MAX, n));

export async function runUploadTest(
	options: ThroughputOptions = {},
): Promise<ThroughputResult | null> {
	const payload = makePayloadFactory();
	let chunk = options.seedMbps
		? clampChunk(
				Math.round((options.seedMbps * UPLOAD_WINDOW_BYTES_PER_MBPS) / UPLOAD_MIN) * UPLOAD_MIN,
			)
		: 1024 * 1024; // first guess, resized from live estimates
	return runPhase(
		options,
		async (meta, signal) => {
			const res = await fetch("/speed/api/upload", {
				method: "POST",
				body: payload(chunk),
				cache: "no-store",
				signal,
			});
			if (!res.ok) throw new Error(`upload endpoint returned ${res.status}`);
			const reply = (await res.json()) as { bytes?: unknown };
			const n = typeof reply.bytes === "number" ? reply.bytes : 0;
			meta.bytes += n;
			if (meta.stableOn) meta.stableBytes += n;
		},
		(est) => {
			chunk = clampChunk(Math.round((est * UPLOAD_WINDOW_BYTES_PER_MBPS) / UPLOAD_MIN) * UPLOAD_MIN);
		},
	);
}
