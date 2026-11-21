import { Hono } from "hono";

/*
 * Measurement endpoints for the /speedtest page (src/web/speedtest.tsx).
 * Stateless like the rest of the worker — no bindings, no storage.
 *
 *   GET  /latency            minimal JSON, timed by the client for ping/jitter
 *   GET  /download?bytes=N   streams exactly N bytes of random data
 *   POST /upload             drains the request body, reports the byte count
 */

export const speedtest = new Hono<{ Bindings: CloudflareBindings }>();

const DEFAULT_BYTES = 100 << 20; // 100 MiB when the query is missing or invalid
const MAX_BYTES = 1_000_000_000; // hard ceiling, keeps Content-Length honest

// One MiB of random data, generated once per isolate and reused by every
// download stream. Random bytes defeat any intermediary that might compress
// a compressible payload. getRandomValues caps at 64 KiB per call.
const CHUNK_SIZE = 1 << 20;
let chunk: Uint8Array | undefined;
const getChunk = (): Uint8Array => {
	if (!chunk) {
		chunk = new Uint8Array(CHUNK_SIZE);
		for (let off = 0; off < CHUNK_SIZE; off += 65536) {
			crypto.getRandomValues(chunk.subarray(off, off + 65536));
		}
	}
	return chunk;
};

speedtest.get("/latency", (c) => {
	c.header("Cache-Control", "no-store");
	return c.json({ ok: true });
});

speedtest.get("/download", (c) => {
	c.header("Cache-Control", "no-store");
	const raw = Number(c.req.query("bytes"));
	const bytes = Number.isFinite(raw)
		? Math.min(Math.max(Math.floor(raw), 1), MAX_BYTES)
		: DEFAULT_BYTES;

	const buf = getChunk();
	let remaining = bytes;
	// pull-based stream: enqueue subarray views of the cached chunk, no
	// per-byte CPU, exactly `bytes` delivered to match Content-Length
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			const n = Math.min(remaining, buf.length);
			controller.enqueue(n === buf.length ? buf : buf.subarray(0, n));
			remaining -= n;
			if (remaining <= 0) controller.close();
		},
	});

	return new Response(body, {
		headers: {
			"Content-Type": "application/octet-stream",
			"Content-Length": String(bytes),
			"Cache-Control": "no-store",
		},
	});
});

speedtest.post("/upload", async (c) => {
	c.header("Cache-Control", "no-store");
	let bytes = 0;
	const reader = c.req.raw.body?.getReader();
	if (reader) {
		try {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				bytes += value.byteLength;
			}
		} catch {
			// client aborted mid-test; report what made it through
			await reader.cancel().catch(() => {});
		}
	}
	return c.json({ bytes });
});
