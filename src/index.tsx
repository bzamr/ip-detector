/** @jsxImportSource hono/jsx */

import { Hono } from "hono";
import { extractGeo, type GeoData } from "./geo";
import { Shell } from "./web/shell";
import { DNS_TYPES, dohQuery, isValidName, reverseName } from "./dns/doh";
import { enrichIp, isIp } from "./dns/enrich";
import {
	decodeDnsQueryParam,
	DOH_WIRE_CONTENT_TYPE,
	DNS_HEADER_SIZE,
	relayDnsQuery,
	tokenMatches,
} from "./dns/relay";
import { byteStream, countRequestBody, parseByteCount } from "./speed/payload";

const app = new Hono<{ Bindings: CloudflareBindings }>();

// Data is per-client, never cache it anywhere.
const noStore = (c: { header: (name: string, value: string) => void }) =>
	c.header("Cache-Control", "no-store");

const getGeo = (c: { req: { raw: Request } }): GeoData =>
	extractGeo(c.req.raw.cf as IncomingRequestCfProperties | undefined, c.req.raw.headers);

// The pages are a React client app; the worker serves the shell + JSON endpoints.
app.get("/", (c) => {
	noStore(c);
	return c.html(<Shell title="ip-detector — what's my IP?" />);
});

app.get("/dns", (c) => {
	noStore(c);
	return c.html(<Shell title="ip-detector — DNS leak test" />);
});

app.get("/speed", (c) => {
	noStore(c);
	return c.html(<Shell title="ip-detector — speed test" />);
});

app.get("/json", (c) => {
	noStore(c);
	return c.json(getGeo(c));
});

app.get("/headers", (c) => {
	noStore(c);
	const headers: Record<string, string> = {};
	c.req.raw.headers.forEach((value, name) => {
		headers[name] = value;
	});
	return c.json({
		headers,
		cf: (c.req.raw as Request).cf ?? null,
	});
});

app.get("/dns/api/enrich", async (c) => {
	noStore(c);
	const ip = c.req.query("ip") ?? "";
	if (!isIp(ip)) return c.json({ error: "Invalid IP address" }, 400);
	const info = await enrichIp(ip);
	if (!info) return c.json({ error: "Upstream enrichment unavailable" }, 502);
	return c.json(info);
});

app.get("/dns/api/lookup", async (c) => {
	noStore(c);
	const name = (c.req.query("name") ?? "").trim().toLowerCase();
	const type = (c.req.query("type") ?? "A").toUpperCase();
	if (!isValidName(name)) return c.json({ error: "Invalid domain name" }, 400);
	if (!DNS_TYPES.has(type)) return c.json({ error: "Unsupported record type" }, 400);
	const answer = await dohQuery(name, type);
	if (!answer) return c.json({ error: "Upstream DNS unavailable" }, 502);
	return c.json(answer);
});

app.get("/dns/api/ptr", async (c) => {
	noStore(c);
	const ip = c.req.header("CF-Connecting-IP") ?? "";
	const rev = reverseName(ip);
	if (!rev) return c.json({ ip: ip || null, ptr: null });
	const answer = await dohQuery(rev, "PTR");
	const ptrs = (answer?.Answer ?? [])
		.map((r) => r.data)
		.filter((d): d is string => typeof d === "string" && d.length > 0);
	return c.json({ ip: ip || null, ptr: ptrs.length ? ptrs : null });
});

// Personal DoH resolver (RFC 8484 wire format). Binary relay, not JSON — the
// one exception to the "JSON in/out" worker rule (see AGENTS.md).
app.all("/dns-query", async (c) => {
	if (c.req.method !== "GET" && c.req.method !== "POST") {
		return c.json({ error: "Method not allowed" }, 405);
	}

	// Personal resolver: deny unless a token is configured AND presented.
	const expected = c.env.DOH_TOKEN;
	if (!expected) return c.json({ error: "DOH_TOKEN secret not configured" }, 403);
	const given =
		c.req.header("Authorization")?.replace(/^Bearer /, "") ?? c.req.query("token") ?? "";
	if (!(await tokenMatches(given, expected))) {
		return c.json({ error: "Unauthorized" }, 401);
	}

	// RFC 8484: GET ?dns=base64url or POST application/dns-message body.
	let wire: Uint8Array | null = null;
	if (c.req.method === "GET") {
		wire = decodeDnsQueryParam(c.req.query("dns"));
		if (!wire) return c.json({ error: "Missing or malformed dns parameter" }, 400);
	} else {
		const contentType = c.req.header("content-type") ?? "";
		if (!contentType.startsWith(DOH_WIRE_CONTENT_TYPE)) {
			return c.json({ error: "Unsupported content type" }, 415);
		}
		const body = await c.req.arrayBuffer();
		if (body.byteLength < DNS_HEADER_SIZE) {
			return c.json({ error: "Malformed DNS message" }, 400);
		}
		wire = new Uint8Array(body);
	}

	const result = await relayDnsQuery(wire, c.env.UPSTREAM_DOH_URL);
	if (!result) return c.json({ error: "Upstream DNS unavailable" }, 502);
	return c.body(result.body, 200, {
		"content-type": DOH_WIRE_CONTENT_TYPE,
		"cache-control": result.cacheControl,
	});
});

app.get("/speed/api/latency", (c) => {
	noStore(c);
	return c.json({ ok: true });
});

app.get("/speed/api/download", (c) => {
	noStore(c);
	const bytes = parseByteCount(c.req.query("bytes"));
	if (bytes === null) return c.json({ error: "Invalid byte count" }, 400);
	// Binary measurement payload, not JSON — still thin: a byte stream, no HTML.
	return new Response(byteStream(bytes), {
		headers: {
			"Content-Type": "application/octet-stream",
			"Content-Length": String(bytes),
			"Cache-Control": "no-store",
		},
	});
});

app.post("/speed/api/upload", async (c) => {
	noStore(c);
	return c.json({ bytes: await countRequestBody(c.req.raw) });
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
	console.error(err);
	return c.json({ error: "Internal server error" }, 500);
});

export default app;
