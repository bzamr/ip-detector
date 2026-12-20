import {
	Component,
	useCallback,
	useEffect,
	useRef,
	useState,
	type ReactNode,
} from "react";

import { prepareMapWorker } from "@/lib/map-worker";
import {
	Map,
	MapControls,
	MapMarker,
	MarkerContent,
	MarkerPopup,
	useMap,
} from "@/components/ui/map";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { applyMapTheme, readMapPalette } from "@/lib/map-style";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

/**
 * How long to wait for the basemap before treating the mount as stalled.
 * A healthy load is done in about a second, so this only fires when something
 * went wrong (see `MapLoadWatchdog`).
 */
const MAP_LOAD_TIMEOUT_MS = 8000;

interface IpMapCardProps {
	latitude: number;
	longitude: number;
	/** Location text shown in the marker popup (e.g. "Berlin, DE 🇩🇪"). */
	label: string;
}

/** Map card pinning where the visitor's IP geolocates to. */
export function IpMapCard({ latitude, longitude, label }: IpMapCardProps) {
	// `attempt` restarts the whole sequence: worker preload, then a fresh map.
	const [attempt, setAttempt] = useState(0);
	const [phase, setPhase] = useState<"loading" | "ready" | "failed">("loading");
	// Once a map has mounted and then stalled, MapLibre's module-level worker
	// pool is in a broken state that only a fresh document clears.
	const mountedMap = useRef(false);

	useEffect(() => {
		let cancelled = false;
		mountedMap.current = false;
		setPhase("loading");

		prepareMapWorker()
			.then(() => {
				if (!cancelled) setPhase("ready");
			})
			.catch(() => {
				if (!cancelled) setPhase("failed");
			});

		return () => {
			cancelled = true;
		};
	}, [attempt]);

	useEffect(() => {
		if (phase === "ready") mountedMap.current = true;
	}, [phase]);

	const retry = useCallback(() => {
		if (mountedMap.current) {
			window.location.reload();
			return;
		}
		setAttempt((value) => value + 1);
	}, []);

	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Approximate location</CardTitle>
				<CardDescription>derived from your IP address</CardDescription>
			</CardHeader>
			<CardContent>
				{phase === "failed" ? (
					<MapFallback label={label} onRetry={retry} />
				) : phase === "loading" ? (
					<Skeleton className="h-72 w-full" />
				) : (
					<MapErrorBoundary>
						<div className="h-72 w-full overflow-hidden">
							<Map center={[longitude, latitude]} zoom={10}>
								<MapTheme />
								<MapLoadWatchdog onStall={() => setPhase("failed")} />
								<MapMarker longitude={longitude} latitude={latitude}>
									<MarkerContent>
										<span className="absolute size-8 rounded-full bg-primary/20 blur-[2px]" />
										<span className="relative block size-3.5 rounded-full border-2 border-background bg-primary shadow-[0_0_12px_var(--color-primary)]" />
									</MarkerContent>
									<MarkerPopup closeButton>
										<div className="space-y-1">
											<p className="text-sm font-medium">{label}</p>
											<p className="text-xs text-muted-foreground">
												{latitude.toFixed(4)}, {longitude.toFixed(4)}
											</p>
										</div>
									</MarkerPopup>
								</MapMarker>
								<MapControls showZoom />
							</Map>
						</div>
					</MapErrorBoundary>
				)}
			</CardContent>
		</Card>
	);
}

/** Shown when the basemap cannot be drawn; keeps the location readable. */
function MapFallback({ label, onRetry }: { label: string; onRetry: () => void }) {
	return (
		<div className="flex h-72 w-full flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border px-4 text-center">
			<div className="space-y-1">
				<p className="text-sm font-medium">{label}</p>
				<p className="text-xs text-muted-foreground">
					The basemap could not be loaded.
				</p>
			</div>
			<Button variant="outline" size="sm" onClick={onRetry}>
				Retry map
			</Button>
		</div>
	);
}

/**
 * MapLibre's `Map` reports a failed mount as nothing at all: when its worker
 * pool cannot start the canvas stays blank and `load` never fires, so the
 * component's loading dots spin forever. This watchdog turns that dead end
 * into a visible, retryable failure.
 */
function MapLoadWatchdog({ onStall }: { onStall: () => void }) {
	const { map, isLoaded } = useMap();
	const onStallRef = useRef(onStall);
	onStallRef.current = onStall;

	useEffect(() => {
		if (!map || isLoaded) return;

		const stall = () => onStallRef.current();
		const timer = window.setTimeout(stall, MAP_LOAD_TIMEOUT_MS);

		// A style that fails to fetch fires `error` and never loads: fail fast
		// instead of waiting out the timeout. Errors after the style is in
		// (tiles, glyphs, sprites) are transient and must not tear the map down.
		const handleError = () => {
			if (!map.isStyleLoaded()) stall();
		};
		map.on("error", handleError);

		return () => {
			window.clearTimeout(timer);
			map.off("error", handleError);
		};
	}, [map, isLoaded]);

	return null;
}

/**
 * Repaints the basemap with the site palette. Listens for `style.load` because
 * every style swap resets MapLibre's paint properties (and a diffed reload
 * never touches React state); applies immediately when the style is already in.
 */
function MapTheme() {
	const { map } = useMap();

	useEffect(() => {
		if (!map) return;

		const apply = () => applyMapTheme(map, readMapPalette());
		if (map.isStyleLoaded()) apply();
		map.on("style.load", apply);

		return () => {
			map.off("style.load", apply);
		};
	}, [map]);

	return null;
}

/**
 * A WebGL-less browser or failed map init would otherwise rethrow during
 * render and blank the whole page; this keeps the failure contained to the
 * card. MapLibre init throws synchronously from a render-phase state update.
 */
class MapErrorBoundary extends Component<
	{ children: ReactNode },
	{ failed: boolean }
> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	render() {
		return this.state.failed ? (
			<p className="text-sm text-muted-foreground">
				Map could not be loaded in this browser.
			</p>
		) : (
			this.props.children
		);
	}
}
