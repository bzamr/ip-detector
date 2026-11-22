/**
 * Ambient merge into the wrangler-generated CloudflareBindings interface.
 * Secrets set with `wrangler secret put` never appear in generated types, so
 * they are declared here. Local dev equivalents go in `.dev.vars`.
 */

interface CloudflareBindings {
	/** Personal DoH endpoint (src/index.tsx /dns-query): deny-all when unset. */
	DOH_TOKEN?: string;
}
