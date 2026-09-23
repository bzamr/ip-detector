# ip-detector

A Cloudflare Worker that shows you everything the edge knows about your connection — built with [Hono](https://hono.dev).

Inspired by [ifconfig.me](https://ifconfig.me) and [ipinfo.io](https://ipinfo.io).

## Endpoints

| Route | Description |
|---|---|
| `GET /` | [Gruvbox](https://github.com/morhetz/gruvbox)-dark landing page: your IP, location, network, connection and client details |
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

All responses are per-client and marked `Cache-Control: no-store`.

## Deploy

```sh
bunx wrangler deploy
```

## Typegen

[Generate/sync types](https://developers.cloudflare.com/workers/wrangler/commands/#types) from the Worker configuration:

```sh
bun run cf-typegen
```
