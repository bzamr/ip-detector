# ip-detector

A Cloudflare Worker that shows you everything the edge knows about your connection — built with [Hono](https://hono.dev).

Inspired by [ifconfig.me](https://ifconfig.me) and [ipinfo.io](https://ipinfo.io).

## Endpoints

| Route | Description |
|---|---|
| `GET /` | Cyberdeck landing page (phosphor-green terminal theme): your IP, location, network, connection and client details |
| `GET /json` | All of the above as JSON |
| `GET /headers` | Raw request headers + the full `request.cf` object |

Data comes straight from [Cloudflare's `request.cf` properties](https://developers.cloudflare.com/workers/runtime-apis/request/#the-cf-property) and headers (`CF-Connecting-IP`, `CF-RAY`, …) — stateless, no bindings, no storage.

## Example

```sh
curl https://<your-worker-domain>/json
```

```json
{
	"ip": "203.0.113.7",
	"cfRay": "9a1b2c3d4e5f6078-FRA",
	"geo": {
		"country": "CH",
		"city": "Zürich",
		"region": "Zurich",
		"regionCode": "ZH",
		"continent": "EU",
		"postalCode": "8010",
		"latitude": "47.395",
		"longitude": "8.4488",
		"timezone": "Europe/Zurich",
		"isEUCountry": null
	},
	"network": {
		"asn": 9009,
		"asOrganization": "M247 Europe - Zurich Infrastructure",
		"colo": "FRA"
	},
	"connection": {
		"httpProtocol": "HTTP/1.1",
		"tlsVersion": "TLSv1.3",
		"tlsCipher": "AEAD-AES256-GCM-SHA384",
		"rtt": 8
	},
	"client": {
		"userAgent": "curl/8.21.0",
		"acceptLanguage": "en-US,en;q=0.9"
	}
}
```

## Develop

```sh
bun install
bun run dev
```

Dev runs on [Vite](https://vite.dev) with the [Cloudflare Workers Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/) — one process serves the Worker (via workerd) and compiles Tailwind on the fly. `bun run build` produces the standard build output (`dist/worker/`), `bun run deploy` builds then runs `wrangler deploy`. All responses are per-client and marked `Cache-Control: no-store`.

## Styling

[Tailwind CSS v4](https://tailwindcss.com) via the [`@tailwindcss/vite`](https://tailwindcss.com/docs/installation/using-vite) plugin — design tokens declared in [`src/web/app.css`](src/web/app.css) through `@theme` (each token, e.g. `--color-signal`, `--color-telemetry`, `--shadow-glow-box`, is emitted as a CSS variable on `:root`) and consumed by the utilities in [`src/web/landing.tsx`](src/web/landing.tsx). The compiled CSS is imported with Vite's `?inline` query and inlined into the HTML response (no external assets). The full palette reference lives in [design.md](design.md).

## Deploy

```sh
bunx wrangler deploy
```

## Typegen

[Generate/sync types](https://developers.cloudflare.com/workers/wrangler/commands/#types) from the Worker configuration:

```sh
bun run cf-typegen
```
