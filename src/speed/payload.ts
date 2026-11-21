/**
 * Byte payloads for the speed measurement endpoints (/speed/api/*).
 * Stateless like the rest of the worker — no bindings, no storage.
 */

export const DEFAULT_BYTES = 100 << 20; // 100 MiB when the query is omitted
export const MAX_BYTES = 1_000_000_000; // hard ceiling, keeps Content-Length honest

/**
 * Parses the `bytes` query parameter. `undefined` → the default; anything
 * non-numeric, non-integer, zero/negative or above the ceiling → null
 * (the route answers 400).
 */
export function parseByteCount(raw: string | undefined): number | null {
	if (raw === undefined) return DEFAULT_BYTES;
	const n = Number(raw);
	if (!Number.isInteger(n) || n < 1 || n > MAX_BYTES) return null;
	return n;
}

// One MiB of random data, generated once per isolate and reused by every
// download stream. Random bytes defeat any intermediary that might compress
// a compressible payload. getRandomValues caps at 64 KiB per call.
const CHUNK_SIZE = 1 << 20;
let chunk: Uint8Array | undefined;
function getChunk(): Uint8Array {
	if (!chunk) {
		chunk = new Uint8Array(CHUNK_SIZE);
		for (let off = 0; off < CHUNK_SIZE; off += 65536) {
			crypto.getRandomValues(chunk.subarray(off, off + 65536));
		}
	}
	return chunk;
}

/**
 * A pull-based stream delivering exactly `total` bytes from the cached
 * random chunk (subarray views — no per-byte CPU), so Content-Length stays
 * honest and the client can rely on the byte count.
 */
export function byteStream(total: number): ReadableStream<Uint8Array> {
	const buf = getChunk();
	let remaining = total;
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			const n = Math.min(remaining, buf.length);
			controller.enqueue(n === buf.length ? buf : buf.subarray(0, n));
			remaining -= n;
			if (remaining <= 0) controller.close();
		},
	});
}

/** Counts and discards a request body — the upload measurement. */
export async function countRequestBody(request: Request): Promise<number> {
	let bytes = 0;
	const reader = request.body?.getReader();
	if (!reader) return 0;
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
	return bytes;
}
