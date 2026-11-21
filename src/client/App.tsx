import { LandingPage } from "@/pages/landing";
import { DnsPage } from "@/pages/dns";

/** Minimal pathname routing for the two pages (no router dependency). */
export default function App() {
	switch (location.pathname) {
		case "/dns":
			return <DnsPage />;
		default:
			return <LandingPage />;
	}
}
