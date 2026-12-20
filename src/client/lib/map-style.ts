/**
 * Cyberdeck repaint for the CARTO dark-matter basemap.
 *
 * The stock basemap is a neutral near-black that reads as a foreign embed on a
 * page built from the app tokens. Rather than vendoring a 60 KB style or a
 * second tile provider, this module keeps CARTO's cartography and recolors
 * every layer by role.
 *
 * The colors are not declared here: they live as `--map-*` tokens in the
 * `.dark` block of `src/web/app.css` (which reference `--background`,
 * `--foreground`, `--primary`, `--muted-foreground` and `--chart-3`). Reading
 * them at runtime keeps the map in sync with the rest of the design system.
 *
 * MapLibre resets paint properties whenever `Map#setStyle` runs, so the
 * applier is idempotent and must run after every style load.
 */
import type * as MapLibreGL from "maplibre-gl";

/** CSS custom properties that make up the basemap palette. */
const MAP_TOKENS = {
	land: "--map-land",
	park: "--map-park",
	residential: "--map-residential",
	water: "--map-water",
	waterway: "--map-waterway",
	path: "--map-path",
	roadCase: "--map-road-case",
	roadMinor: "--map-road-minor",
	roadSecondary: "--map-road-secondary",
	roadPrimary: "--map-road-primary",
	roadMajor: "--map-road-major",
	rail: "--map-rail",
	building: "--map-building",
	buildingOutline: "--map-building-outline",
	boundaryMinor: "--map-boundary-minor",
	boundary: "--map-boundary",
	boundaryStrong: "--map-boundary-strong",
	text: "--map-text",
	textMuted: "--map-text-muted",
	textDim: "--map-text-dim",
	halo: "--map-halo",
	icon: "--map-icon",
} as const;

export type MapPalette = {
	-readonly [K in keyof typeof MAP_TOKENS]: string;
};

/** Resolve the map palette from the document's CSS custom properties. */
export function readMapPalette(): MapPalette {
	const computed = getComputedStyle(document.documentElement);
	const palette = {} as MapPalette;
	for (const key of Object.keys(MAP_TOKENS) as Array<keyof MapPalette>) {
		palette[key] = computed.getPropertyValue(MAP_TOKENS[key]).trim();
	}
	return palette;
}

type PaintProperty = Parameters<MapLibreGL.Map["setPaintProperty"]>[1];
type PaintOverrides = Partial<Record<PaintProperty, string>>;

type PaintRule = {
	/** Matches a CARTO layer id (the basemap's stable naming contract). */
	match: RegExp;
	paint: (palette: MapPalette) => PaintOverrides;
};

type ColorRule = {
	match: RegExp;
	color: (palette: MapPalette) => string;
};

/** Road class → fill color, shared by roads, bridges and tunnels. */
const ROAD_FILL_RULES: ColorRule[] = [
	{ match: /path/, color: (p) => p.path },
	{ match: /(service|minor)/, color: (p) => p.roadMinor },
	{ match: /sec/, color: (p) => p.roadSecondary },
	{ match: /pri/, color: (p) => p.roadPrimary },
	{ match: /(trunk|mot)/, color: (p) => p.roadMajor },
];

const FILL_RULES: PaintRule[] = [
	{ match: /^water$/, paint: (p) => ({ "fill-color": p.water }) },
	{ match: /^building$/, paint: (p) => ({ "fill-color": p.building }) },
	{
		match: /^building-top$/,
		paint: (p) => ({
			"fill-color": p.building,
			"fill-outline-color": p.buildingOutline,
		}),
	},
	{ match: /^park_/, paint: (p) => ({ "fill-color": p.park }) },
	{
		match: /^landuse_residential$/,
		paint: (p) => ({ "fill-color": p.residential }),
	},
];

const LINE_RULES: PaintRule[] = [
	{ match: /^waterway$/, paint: (p) => ({ "line-color": p.waterway }) },
	{ match: /^boundary_country/, paint: (p) => ({ "line-color": p.boundaryStrong }) },
	{ match: /^boundary_state/, paint: (p) => ({ "line-color": p.boundary }) },
	{ match: /^boundary/, paint: (p) => ({ "line-color": p.boundaryMinor }) },
	{ match: /^aeroway/, paint: (p) => ({ "line-color": p.roadCase }) },
	{ match: /^(rail|.*_rail)/, paint: (p) => ({ "line-color": p.rail }) },
	{ match: /path/, paint: (p) => ({ "line-color": p.path }) },
	{ match: /case/, paint: (p) => ({ "line-color": p.roadCase }) },
];

const SYMBOL_COLOR_RULES: ColorRule[] = [
	{ match: /^(watername|waterway_label)/, color: (p) => p.textDim },
	{ match: /^poi_/, color: (p) => p.textDim },
	{ match: /^roadname_(major|pri)/, color: (p) => p.text },
	{ match: /^roadname_/, color: (p) => p.textDim },
	{ match: /^place_(city|capital).*(r6|r7|z7)/, color: (p) => p.textMuted },
	{ match: /^place_(city|capital)/, color: (p) => p.text },
	{ match: /^place_town$/, color: (p) => p.text },
	{ match: /^place_(villages|hamlet)$/, color: (p) => p.textMuted },
	{ match: /^place_suburbs$/, color: (p) => p.textDim },
	{ match: /^place_continent$/, color: (p) => p.textDim },
	{ match: /^place_(country|state)/, color: (p) => p.text },
];

function firstMatch<T extends { match: RegExp }>(
	rules: T[],
	id: string,
): T | undefined {
	return rules.find((rule) => rule.match.test(id));
}

function paintOverrides(
	layer: MapLibreGL.LayerSpecification,
	palette: MapPalette,
): PaintOverrides | null {
	const { id } = layer;

	// House numbers are intentionally invisible in the stock style; water_shadow
	// is a transparent offset fill. Leave both as authored.
	if (id === "housenumber" || id === "water_shadow") return null;

	switch (layer.type) {
		case "background":
			return { "background-color": palette.land };

		case "fill":
			return (
				firstMatch(FILL_RULES, id)?.paint(palette) ?? {
					"fill-color": palette.land,
				}
			);

		case "line":
			return (
				firstMatch(LINE_RULES, id)?.paint(palette) ?? {
					"line-color":
						firstMatch(ROAD_FILL_RULES, id)?.color(palette) ??
						palette.roadMinor,
				}
			);

		case "symbol":
			return {
				"text-color":
					firstMatch(SYMBOL_COLOR_RULES, id)?.color(palette) ??
					palette.textMuted,
				"text-halo-color": palette.halo,
				"icon-color": palette.icon,
			};

		default:
			return null;
	}
}

/**
 * Repaint the basemap in place. Safe to call repeatedly (theme switches, style
 * reloads); layers that disappear between reads are skipped.
 */
export function applyMapTheme(map: MapLibreGL.Map, palette: MapPalette) {
	const style = map.getStyle();
	if (!style?.layers) return;

	// Only repaint the vector basemap. Data layers the client adds later (routes,
	// arcs, GeoJSON) must keep the colors they were given.
	const basemapSources = new Set(
		Object.entries(style.sources ?? {})
			.filter(([, source]) => source.type === "vector")
			.map(([id]) => id),
	);

	for (const layer of style.layers) {
		if (
			layer.type !== "background" &&
			!(layer.source && basemapSources.has(layer.source))
		) {
			continue;
		}

		const overrides = paintOverrides(layer, palette);
		if (!overrides) continue;

		for (const [property, value] of Object.entries(overrides)) {
			if (!value) continue;
			try {
				map.setPaintProperty(layer.id, property as PaintProperty, value);
			} catch {
				// The style may swap while we walk it; the next load reapply covers it.
			}
		}
	}
}
