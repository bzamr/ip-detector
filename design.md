# ip-detector — visual design directions

Five complete style + palette proposals for the landing page. Each is a full,
self-consistent look — applying one is a `css`-string swap in
[`src/web/styles.ts`](src/web/styles.ts) plus optional structural tweaks in
[`src/web/landing.tsx`](src/web/landing.tsx).

**Status:** Style 2 — **Cyberdeck** — was chosen and shipped as the first
implementation (Hono JSX + custom Tailwind tokens). It has since been superseded
by a **shadcn/ui redesign using the `Lyra` style preset** (boxy, mono-first,
square corners) **recolored to the Cyberdeck palette** — see
`src/web/app.css` (`.dark` token block) and the README's Architecture section.
The React client lives in `src/client/`; the legacy server-rendered pages this
document refers to no longer exist. The document below remains as palette
history and token-model reference.

---

## 1. Project context

The page is a single HTML string with an inline `<style>` (no external assets, no CDN,
no framework). It shows, top to bottom:

1. `.tag` — the `ip-detector` eyebrow label
2. `h1` — "Your connection, inspected at the edge"
3. `.ip-box` — the visitor's IP in large type + a **Copy** button (clipboard + "Copied!" swap)
4. `.grid` — four data cards (**Location**, **Network**, **Connection**, **Client**), each a
   list of label/value rows; missing values render as a dimmed `—` (`.v.na`)
5. `footer` — two fake shell prompts: `$ curl <origin>/json` and `$ curl <origin>/headers`

### Constraints every style must respect

- Single-file output: all CSS inline, no webfonts fetched remotely (system font stacks only).
- All dynamic values HTML-escaped (`esc()`); `Cache-Control: no-store` unchanged.
- Keep the four data sections, the Copy button behavior, and the curl footer affordances.
- Responsive: cards flow via `repeat(auto-fit, minmax(17rem, 1fr))`; rows stack under 480px.
- Audience is developers — people who visit the page *and* people who curl it. Any style
  should still read as a precision tool, not a marketing site.
- Label/value pairs are the dominant content: the palette must give a clear
  label ↔ value hierarchy (label dimmer, value brighter) and a readable N/A state.

---

## 2. Shared token model

All five palettes are expressed with the same semantic roles, so switching style = rebinding
these tokens. The selectors below refer to the markup elements in `src/web/landing.tsx`
(which carry Tailwind utilities bound to these tokens, e.g. `.ip` → `text-signal`):

| Token | Role | Maps to |
|---|---|---|
| `bg` | page background | `body` |
| `surface` | raised panels | `.ip-box`, `.card`, `footer` |
| `border` | panel outlines & row dividers | `.ip-box`, `.card`, `.row` |
| `fg` | primary text | `body`, `.v` |
| `fg-muted` | labels, secondary text | `.k`, `footer .p` |
| `fg-na` | dimmed `—` for missing values | `.v.na` |
| `accent` | headline identity + focus | `h1`, `.btn:focus-visible` |
| `ip` | the hero value (must pop) | `.ip` |
| `card-title` | card headings | `.card h2` |
| `link` | URLs in the curl footer | `footer .a` |
| `cmd` | the `curl` keyword | `footer .c` |
| `radius` | corner language | `.ip-box`, `.card`, `.btn`, `footer` |
| `texture` | optional bg pattern / gradient / glow | `body`, panels |

Typography per style uses **system stacks only** (no downloads): the existing
`ui-monospace, 'JetBrains Mono', 'Cascadia Code', Menlo, Consolas, monospace` for
terminal-flavored styles; `'Helvetica Neue'` for the Swiss style; a sans stack for glass.

Accessibility note: each palette keeps label-vs-value contrast around or above 4.5:1 for
the label/value pairs. The dimmed `—` N/A glyph is intentionally low-contrast in all
styles — it mirrors the current Gruvbox behavior (it's punctuation, not content).

---

## 3. The five styles

---

### Style 1 — Nordic Frost (Nord)

**Mood:** calm, ordered, cool — the quiet professional. Nord's desaturated blues read as
"engineered, not decorated"; nothing glows, nothing shouts.

| Token | Hex | Source | Used on |
|---|---|---|---|
| `bg` | `#2E3440` | nord0 | `body` |
| `surface` | `#3B4252` | nord1 | `.ip-box`, `.card`, `footer` |
| `border` | `#434C5E` / `#4C566A` | nord2 / nord3 | outlines, `.row` dividers, button |
| `fg` | `#ECEFF4` | nord6 | headings, `.v` |
| `fg-muted` | `#D8DEE9` | nord4 | `.k`, body copy |
| `fg-na` | `#4C566A` | nord3 | `.v.na` |
| `accent` (card titles) | `#8FBCBB` | nord7 | `.card h2` |
| `ip` | `#88C0D0` | nord8 | `.ip`, `.btn:focus-visible` outline, `footer .a` |
| `tag/cmd` | `#81A1C1` | nord9 | `.tag`, `footer .c` |
| `radius` | `.5rem` | | all panels |
| `texture` | none — flat fills, one soft shadow | | |

**Typography:** the existing mono stack everywhere. Headings at weight 600.
**Layout treatment:** identical structure to today (bordered rounded cards), just
re-tinted; one restrained `0 2px 8px rgba(46,52,64,.4)` shadow on the IP box.
**States:** button hover lightens surface (`#434C5E → #4C566A`); focus is a 2px `#88C0D0` ring.

**Choose this if:** you want minimal diff from the current page and a theme that won't
date. It's the "safe, excellent" option.

---

### Style 2 — Cyberdeck

**Mood:** loud, phosphor-glow hacker terminal. Near-black field, neon green signal color,
cyan secondary, one magenta hit. The page becomes a machine you're jacked into.

| Token | Hex | Used on |
|---|---|---|
| `bg` | `#050807` | `body` |
| `texture` | faint 28px grid: `repeating-linear-gradient` at `rgba(0,255,156,.03)` | `body` |
| `surface` | `rgba(0,255,156,.03–.04)` glass-tint panels | `.ip-box`, `.card`, `footer` |
| `border` | `rgba(0,255,156,.22–.35)` (+ outer glow shadows) | panels |
| `fg` | `#D7FFEB` | body, `.v` |
| `fg-muted` | `#5F8A75` | `.k` (uppercase, tracked) |
| `fg-na` | `#2E4A3C` | `.v.na` |
| `accent` (primary) | `#00FF9C` | `h1`, `.ip`, footer glow |
| `accent` (secondary) | `#00E5FF` | `.tag`, `.card h2`, `footer .a` |
| `accent` (tertiary) | `#FF2D95` | `.card h2::before` marker, `footer .c` |
| `radius` | `2px` — sharp, machine-cut | all panels |
| `row divider` | `1px dashed rgba(0,255,156,.15)` | `.row` |

**Typography:** mono stack everywhere; labels go `uppercase`, `.05em` tracked, `.75rem`.
**Signature moves:** text-shadow glow on `h1` / `.ip` (`0 0 14px rgba(0,255,156,.45+)`);
outline-only buttons that flood with glow on hover; magenta `▸` prefix on card titles.
**States:** `.btn:hover{background:rgba(0,255,156,.12); box-shadow:0 0 12px rgba(0,255,156,.4)}`.

**Choose this if:** you want personality and the "whoa" factor; it's the most
opinionated dark theme and pairs perfectly with the curl footer.

---

### Style 3 — Blueprint

**Mood:** a technical drawing sheet. White line-work and annotations on blueprint blue,
fine drafting grid, dashed dividers, numbered sheets. The page literally looks like the
*inspection drawing* of your connection.

| Token | Hex / value | Used on |
|---|---|---|
| `bg` | `#0B3D6E` | `body` |
| `texture` | drafting grid — 24px minor lines `rgba(255,255,255,.05)`, 120px major lines `rgba(255,255,255,.09)` | `body` |
| `surface` | transparent (line-work only, no fills) | `.ip-box`, `.card`, `footer` |
| `border` | `rgba(255,255,255,.35–.55)` solid frames; `.ip-box` gets a double frame via `outline:1px solid rgba(255,255,255,.3); outline-offset:4px` | panels |
| `fg` | `#FFFFFF` | `h1`, `.v`, `.ip` |
| `fg-muted` | `#A8C8F0` | `.k`, annotations |
| `fg-na` | `#6E93C4` | `.v.na` |
| `accent` | `#9FC5FF` | `.tag`, card index numbers |
| `accent` (redline) | `#FF7A6B` | `footer .c`, hover fills — the architect's red pen |
| `radius` | `0` — drafting doesn't round | all panels |
| `row divider` | `1px dashed rgba(255,255,255,.2)` | `.row` |

**Typography:** mono stack everywhere.
**Signature moves:** CSS counters number the cards like drawing sheets —
`.card h2::before{content:"0" counter(card) " · ";color:#9FC5FF}`; the Copy button inverts
on hover (`background:#FFFFFF; color:#0B3D6E`) like ink-stamped approval.
**States:** hover inversion; focus = solid white outline.

**Choose this if:** you want a theme that's dark *and* unlike every other dev tool —
thematic, memorable, still fully monochrome-legible.

---

### Style 4 — Aurora Glass

**Mood:** modern dark SaaS. Deep space-navy with violet/cyan/pink aurora blobs behind
frosted-glass panels. The one style that drops global monospace — UI chrome in a clean
sans, data still in mono.

| Token | Hex / value | Used on |
|---|---|---|
| `bg` | `#0B1020` | `body` |
| `texture` | fixed aurora: `radial-gradient` blobs — violet `rgba(124,58,237,.35)`, cyan `rgba(34,211,238,.28)`, pink `rgba(244,114,182,.22)` | `body` (`background-attachment:fixed`) |
| `surface` | `rgba(255,255,255,.05–.07)` + `backdrop-filter: blur(12–14px) saturate(140%)` | `.ip-box`, `.card`, `footer` |
| `border` | `rgba(255,255,255,.12–.14)` | panels |
| `fg` | `#F1F5F9` / `#E2E8F0` | headings / `.v` |
| `fg-muted` | `#94A3B8` | `.k` |
| `fg-na` | `#475569` | `.v.na` |
| `accent` | `#A5B4FC` (indigo) | `.tag`, `.card h2` (+ gradient dot `::before`) |
| `ip` | gradient text `#A78BFA → #22D3EE`, `background-clip:text` — mono font | `.ip` |
| `link` | `#67E8F9` | `footer .a` |
| `cmd` | `#C4B5FD` | `footer .c` |
| `prompt` | `#64748B` | `footer .p` |
| `radius` | `1rem` + shadow `0 8px 32px rgba(2,6,23,.5)` | panels |
| `font` | `Inter, 'SF Pro Display', system-ui, …` sans for chrome; mono for `.ip` and `footer` | |

**Signature moves:** gradient-clipped IP; glass cards that lift on hover
(`translateY(-2px)`, border brightens to `rgba(255,255,255,.2)`); gradient dot markers
on card titles.
**States:** hover lift; focus ring `#A5B4FC`.

**Choose this if:** you want the page to feel like a contemporary product
(ifconfig.me's slick modern cousin) rather than a terminal toy.

---

### Style 5 — Swiss Paper

**Mood:** daylight editorial. Warm paper white, near-black ink, one hard red accent,
hairline rules, big Helvetica type. No panels, no shadows, no radius — hierarchy built
entirely from weight, scale and rules. The only light theme of the set.

| Token | Hex / value | Used on |
|---|---|---|
| `bg` | `#FAFAF7` | `body` |
| `surface` | none — transparency; structure is rules + whitespace | |
| `border` | strong rules `#111111` (3px top / 1px bottom on `.ip-box`, 1px top on cards, 1px top on footer); hairlines `#E3E1DB` | `.row` dividers |
| `fg` | `#111111` | everything primary, incl. `.ip` |
| `fg-muted` | `#9C9A93` | `.v.na`, `footer .p` |
| `accent` | `#E4442E` | `.tag`, `.btn:hover`, `footer .c` |
| `radius` | `0` | all |
| `font` | `'Helvetica Neue', Helvetica, Arial, sans-serif` everywhere — including the big IP; mono **only** in the footer curl prompts | |

**Typography:** the biggest type scale of the five — `h1` up to `2.75rem` at weight 800,
tight `-.02em` tracking; IP up to `3rem` weight 800.
**Signature moves:** cards lose backgrounds entirely and become ruled sections with a
solid top rule; Copy button is solid ink, flooding red on hover; grid gap widens to
`2rem` so whitespace does the separating.
**States:** hover = red flood; focus = 2px `#111` outline. `<meta name="color-scheme">`
flips to **light**.

**Choose this if:** you want maximum differentiation (it's the only daylight option),
editorial confidence, and effortless readability in bright environments.

---

## 4. Comparison

| | 1 Nordic Frost | 2 Cyberdeck | 3 Blueprint | 4 Aurora Glass | 5 Swiss Paper |
|---|---|---|---|---|---|
| World | dark | dark | dark | dark | **light** |
| Energy | calm | loud | precise | polished | bold-typographic |
| Signature texture | none | neon grid + glow | drafting grid | aurora blobs + blur | rules & whitespace |
| Radius | .5rem | 2px | 0 | 1rem | 0 |
| Font | mono | mono | mono | sans + mono data | Helvetica (+ mono footer) |
| Personality | reliable | rebellious | meticulous | contemporary | editorial |
| Diff from current theme | small | large | large | large | large |

**Quick chooser:** safest upgrade → **1**; most fun → **2**; most distinctive concept →
**3**; most "product-like" → **4**; only light option → **5**.

---

## 5. Applying a style to the current page

The page is rendered server-side by Hono JSX: `src/index.tsx` returns `<Landing>` from
[`src/web/landing.tsx`](src/web/landing.tsx). Styling is **Tailwind CSS v4** (via the
`@tailwindcss/vite` plugin, on top of Vite + the Cloudflare Workers Vite plugin): the
active palette is declared as `@theme` design tokens (emitted as CSS variables) in
[`src/web/app.css`](src/web/app.css) — currently Style 2 — Cyberdeck — and the markup
consumes them via utilities (`text-signal`, `border-frame-hi`, `shadow-glow-box`, …).
The compiled CSS is imported with Vite's `?inline` query and inlined into the HTML
response.

1. Replace the `@theme` token block in `src/web/app.css` with the chosen style's palette,
   or keep the token names and swap their values for a minimal diff.
2. Flip `<meta name="color-scheme">` to `light` **only for Swiss Paper**, and update the
   `theme-color` meta to its `bg`.
3. Structural tweaks (texture layers on `body`, `::before` markers, font stacks) go in
   `app.css`'s `@layer base` block; markup changes go in `src/web/landing.tsx`. The
   `Row`/`Card` components and `sections()` stay data-driven.
4. Update the README's landing-page description (README.md:11).

No other files change; the worker stays stateless and asset-free.
