/**
 * Minimal HTML shell for the React client app. The worker stays thin: it only
 * serves this shell (with the compiled Tailwind CSS inlined) plus the JSON
 * endpoints; all rendering happens client-side.
 */

/** @jsxImportSource hono/jsx */

import { raw } from "hono/html";
import tw from "./app.css?inline";

export const Shell = ({ title }: { title: string }) => {
	const clientSrc = import.meta.env.DEV ? "/src/client/main.tsx" : "/main.js";
	return (
		<>
			{raw("<!doctype html>")}
			<html lang="en" class="dark">
				<head>
					<meta charset="utf-8" />
					<meta name="viewport" content="width=device-width,initial-scale=1" />
					<meta name="color-scheme" content="dark" />
					<meta name="theme-color" content="#0f3040" />
					<title>{title}</title>
					<style>{raw(tw)}</style>
				</head>
				<body class="min-h-screen bg-background font-mono text-foreground antialiased">
					<div id="root" />
					<script type="module" src={clientSrc} />
				</body>
			</html>
		</>
	);
};
