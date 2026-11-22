# AGENTS.md — architecture guide (single source of truth)

This file is the authoritative guide for any agent or contributor working in this repo.
When this file conflicts with older docs, memory of "how it used to be", or code
patterns seen in old branches, **this file wins**. The DNS leak suite (commit `a7f091a`)
is the worked example of every pattern described here.

## What this repo is

`ip-detector`: a Cloudflare **Worker (Hono)** that serves JSON endpoints plus a thin HTML
shell, and a **React 19 + shadcn/ui single-page client** that renders the actual pages.
Styling is Tailwind v4 with shadcn CSS variables — the **Lyra** style preset
(boxy, mono-first, square corners) recolored to the Cyberdeck palette. **Dark-only.**

## Layout

| Path | Role |
|---|---|
| `src/index.tsx` | Hono app: all routes. Pages serve `<Shell>`, everything else is JSON (plus the RFC 8484 wire relay at `/dns-query`). `noStore` on data responses. |
| `src/web/shell.tsx` | The **only** server-side JSX. Inlines compiled CSS, sets `class="dark"`, loads the client bundle. |
| `src/geo.ts` | `request.cf` extraction; its `GeoData` shape is the `/json` payload. |
| `src/<feature>/` | Server-side feature modules (e.g. `src/dns/doh.ts` — DoH JSON proxy; `src/dns/enrich.ts` — ip-api enrichment). |
| `src/client/main.tsx` / `App.tsx` | Entry + pathname-based page switch (no router dependency). |
| `src/client/pages/` | One component per route (`/` → landing, `/dns` → dns). |
| `src/client/components/` | Feature components (`leak-test.tsx`, `lookup-card.tsx`, …). |
| `src/client/components/ui/` | **shadcn registry components — do not hand-edit.** Manage via `npx shadcn add` (style: `base-lyra` in `components.json`). |
| `src/client/lib/api.ts` | Typed fetchers for worker endpoints. |
| `src/client/lib/<feature>/` | **Framework-free logic modules** — pure typed TS, no React, no DOM requirements (e.g. `lib/dns/probes.ts`, `lib/dns/verdict.ts`). Directly runnable/testable with `bun run`. |
| `src/client/hooks/`, `src/client/types.ts` | Shared hooks and payload types. |
| `src/web/app.css` | Tailwind v4 + shadcn tokens. Colors live in the `.dark` block (Cyberdeck palette). |

## Hard rules

1. **Two JSX runtimes.** Default is React (`jsxImportSource: react` in `tsconfig.json`).
   Worker-side JSX files MUST start with `/** @jsxImportSource hono/jsx */`. Never mix.
2. **The worker stays thin**: JSON in/out. No server-side rendering beyond `Shell`, no
   HTML strings, no templates. (One sanctioned exception: the personal DoH relay at
   `/dns-query` speaks RFC 8484 `application/dns-message` wire format — still a pure
   passthrough, no HTML.)
3. **Every data endpoint** sets `Cache-Control: no-store` (use the `noStore` helper in
   `src/index.tsx`) — except the DoH relay, which must emit TTL-based `Cache-Control`
   per RFC 8484 §5.1.
4. **shadcn components come from the registry** (`npx shadcn add <name> -y`), never
   hand-written. Never edit files in `components/ui/`.
5. **Styling** uses the shadcn token utilities (`bg-background`, `text-foreground`,
   `text-muted-foreground`, `bg-primary`, `border-border`, `text-destructive`, …).
   No new colors outside the token set. No light-theme work.
6. **Two typecheck programs.** `bun run typecheck` checks the worker (no DOM lib) and
   the client (`tsconfig.client.json`, DOM + React). Both must pass. Do not add DOM
   types to the worker tsconfig.
7. **Client build**: the `environments.client` block in `vite.config.ts` emits
   `dist/client/main.js` with a **fixed filename** plus font assets. In production the
   `ASSETS` binding serves these before the worker; in dev, Vite serves source paths
   (`/src/client/main.tsx`). Pages pick the URL via
   `import.meta.env.DEV ? "/src/client/main.tsx" : "/main.js"`.
8. **No remote assets/CDN** (fonts are bundled via `@fontsource`). No new runtime
   dependencies without a strong reason.

## Recipe: add a server endpoint

Follow `/dns/api/lookup` in `src/index.tsx`:

```ts
app.get("/<feature>/api/<name>", async (c) => {
	noStore(c);
	// validate c.req.query(...) → return c.json({ error: "…" }, 400) on bad input
	// call a module in src/<feature>/ → return c.json({ error: "…" }, 502) on upstream failure
	return c.json(result);
});
```

## Recipe: add a client feature (worked example: DNS leak suite)

1. **Logic first, framework-free**: `src/client/lib/<feature>/<name>.ts` — pure
   functions, typed results (see `lib/dns/probes.ts` / `lib/dns/verdict.ts`). Port any
   existing measurement logic here unchanged.
2. **Typed API wrapper** in `lib/api.ts` if the feature calls the worker.
3. **UI component** in `components/<name>.tsx` using shadcn primitives
   (Card/CardHeader/CardTitle/CardDescription/CardContent, Button, Badge, Alert,
   Progress, Table, Input, Select, Skeleton). Copy the structure of
   `components/leak-test.tsx`.
4. **Mount it**: add to an existing page, or create `pages/<page>.tsx` and register it
   in the `App.tsx` pathname switch (then add the worker route serving `Shell`).
5. **Shared payload types** go in `types.ts`.

## Verify before handing off

```sh
bun install        # after pulling — deps changed in a7f091a
bun run typecheck  # both programs must pass
bun run build      # worker + client bundles
bun run preview    # then curl / and /<page> and the new endpoint
```

## Reference

- Worked example of every pattern: commit `a7f091a` ("Add DNS leak suite and rebuild
  UI with shadcn Lyra in React") and the README's Architecture section.
- Palette history: `design.md`.
