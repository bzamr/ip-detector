# ip-detector

A Cloudflare Worker that shows you everything the edge knows about your connection — and what your DNS is leaking. The pages are a [React](https://react.dev) app built with [shadcn/ui](https://ui.shadcn.com) (the **Lyra** style preset, recolored to the original Cyberdeck palette), served by a thin [Hono](https://hono.dev) worker.

Inspired by [ifconfig.me](https://ifconfig.me) and [ipinfo.io](https://ipinfo.io).

## Endpoints

| Route | Description |
|---|---|
| `GET /` | Cyberdeck landing page (phosphor-green terminal theme): your IP, location, network, connection and client details |
| `GET /json` | All of the above as JSON |
| `GET /headers` | Raw request headers + the full `request.cf` object |
| `GET /dns` | DNS leak test suite: resolver probe test with verdicts, ECS disclosure, WebRTC leak check, DNS lookup, reverse PTR |
| `GET /dns/api/lookup?name=&type=` | DNS records for a domain (A, AAAA, CNAME, MX, NS, TXT, SOA, CAA, DS, DNSKEY) via Cloudflare DoH JSON |
| `GET /dns/api/enrich?ip=` | ASN/org/country for any IP (ip-api.com, isolate-cached) |
| `GET /dns/api/ptr` | Reverse DNS (PTR) for your own IP |

Data comes straight from [Cloudflare's `request.cf` properties](https://developers.cloudflare.com/workers/runtime-apis/request/#the-cf-property) and headers (`CF-Connecting-IP`, `CF-RAY`, …) — stateless, no bindings, no storage.

## DNS leak test

`/dns` runs a proper resolver leak test, not just another whoami. The page fires browser-side probes at `edns.ip-api.com`; each probe follows a redirect to a fresh random subdomain, your system's DNS path resolves it, and ip-api's authoritative nameserver logs **which recursive resolver actually asked** — correlated by the qname and returned as JSON. That distinguishes a VPN tunnel's DNS from your ISP's resolver.

The suite includes:

- **Resolver leak test** — Standard (9 probes, ~5s) or Extended (26 probes, ~20s) mode; distinct resolvers with hit counts, ASN/org enrichment, and a verdict: *no leak* (all resolvers share your exit ASN), *public resolver detected* (1.1.1.1, 8.8.8.8, Quad9, OpenDNS, AdGuard, NextDNS — secure DNS likely), *possible leak* (resolvers outside your exit network), or *detection blocked* (ad blocker/filter).
- **ECS & secure DNS panel** — shows whether your resolver forwards an EDNS Client Subnet identifying your network to authoritative servers.
- **WebRTC leak check** — STUN ICE probe for public/local IP exposure, with mDNS protection detection.
- **DNS lookup** — records for any domain via the worker (Cloudflare DoH JSON API).
- **Reverse PTR** — for your own IP.

Two things to know:

- Resolver detection is delegated to [ip-api.com](https://ip-api.com) (free tier, 45 req/min, HTTP-only — used server-side only for enrichment). Their nameservers see your probe tokens and your browser IP; this worker itself stores nothing. Ad blockers that blocklist `ip-api.com` will trip the *detection blocked* state.
- A browser can only be shown the resolvers that query ip-api's nameservers — a Worker cannot observe queries to Cloudflare's own authoritative DNS, so a fully self-hosted token domain is not possible on this stack.

```sh
curl https://<your-worker-domain>/dns/api/lookup?name=example.com\&type=A
curl https://<your-worker-domain>/dns/api/enrich?ip=8.8.8.8
```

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
bun run typecheck
```

Dev runs on [Vite](https://vite.dev) with the [Cloudflare Workers Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/) — one process serves the Worker (via workerd), the React client, and compiles Tailwind on the fly. `bun run build` produces the client bundle (`dist/client/main.js` + JetBrains Mono font assets, referenced with stable URLs) and the worker bundle (`dist/worker/`). `bun run deploy` builds then runs `wrangler deploy`. All data responses are per-client and marked `Cache-Control: no-store`.

## Architecture

- **Worker (`src/`)** — Hono: HTML shell for `/` and `/dns`, JSON endpoints (`/json`, `/headers`, `/dns/api/*`), DoH proxying and ip-api enrichment in `src/dns/`, geo extraction in `src/geo.ts`. `src/web/shell.tsx` is the only server-side JSX (it uses a `hono/jsx` import pragma; the project's default JSX runtime is React).
- **Client (`src/client/`)** — React 19 + shadcn/ui (Base UI primitives, `base-lyra` style). Pages in `src/client/pages/`, registry components in `src/client/components/ui/`, DNS test logic (framework-free, unit-testable) in `src/client/lib/dns/`.
- **Styling (`src/web/app.css`)** — Tailwind v4 with shadcn CSS variables; the **Lyra** style preset's structure (square corners, mono-first type via bundled JetBrains Mono) recolored to the Cyberdeck palette (`colorhunt.co/palette/0f3040…`). Dark-only: the shell sets `class="dark"`.
- **Build** — Vite client environment emits `dist/client/main.js` (fixed filename) + font assets; in production Cloudflare serves these before the worker via the `ASSETS` binding; in dev the client is served (and HMR-updated) by Vite at its source path.

## Deploy

```sh
bunx wrangler deploy
```

## Typegen

[Generate/sync types](https://developers.cloudflare.com/workers/wrangler/commands/#types) from the Worker configuration:

```sh
bun run cf-typegen
```
