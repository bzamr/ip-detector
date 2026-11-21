// Vite's `?inline` query returns the compiled Tailwind CSS as a string,
// which <Landing> injects into the HTML response.
declare module "*.css?inline" {
	const content: string;
	export default content;
}
