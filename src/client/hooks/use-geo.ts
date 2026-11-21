import { useEffect, useState } from "react";

import { getGeo } from "@/lib/api";
import type { GeoData } from "@/types";

export interface GeoState {
	loading: boolean;
	error: string | null;
	geo: GeoData | null;
}

/** Fetches the visitor's connection data from /json once on mount. */
export function useGeo(): GeoState {
	const [state, setState] = useState<GeoState>({ loading: true, error: null, geo: null });

	useEffect(() => {
		let alive = true;
		getGeo()
			.then((geo) => {
				if (alive) setState({ loading: false, error: null, geo });
			})
			.catch((err: unknown) => {
				if (alive) setState({ loading: false, error: String(err), geo: null });
			});
		return () => {
			alive = false;
		};
	}, []);

	return state;
}
