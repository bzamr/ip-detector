import { LandingPage } from "@/pages/landing";
import { DnsPage } from "@/pages/dns";
import { SpeedPage } from "@/pages/speed";

/** Minimal pathname routing for the pages (no router dependency). */
export default function App() {
	switch (location.pathname) {
		case "/dns":
			return <DnsPage />;
		case "/speed":
			return <SpeedPage />;
		default:
			return <LandingPage />;
	}
}
