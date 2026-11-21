import { Hono } from "hono";
import { extractGeo, type GeoData } from "./geo";
import { Landing } from "./web/landing";

const app = new Hono<{ Bindings: CloudflareBindings }>();

// Data is per-client, never cache it anywhere.
const noStore = (c: { header: (name: string, value: string) => void }) =>
	c.header("Cache-Control", "no-store");

const getGeo = (c: { req: { raw: Request } }): GeoData =>
	extractGeo(c.req.raw.cf as IncomingRequestCfProperties | undefined, c.req.raw.headers);

app.get("/", (c) => {
	noStore(c);
	const origin = new URL(c.req.url).origin;
	return c.html(<Landing g={getGeo(c)} origin={origin} />);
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

app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((err, c) => {
	console.error(err);
	return c.json({ error: "Internal server error" }, 500);
});

export default app;
