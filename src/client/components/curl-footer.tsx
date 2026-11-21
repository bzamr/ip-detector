import { Card, CardContent } from "@/components/ui/card";

/** The fake shell prompts footer, shared by both pages. */
export function CurlFooter({ origin, lines }: { origin: string; lines: CurlLine[] }) {
	return (
		<Card>
			<CardContent className="space-y-1.5 leading-relaxed">
				{lines.map((line) => (
					<div key={line.path}>
						<span className="text-muted-foreground">$ </span>
						<span className="text-foreground">curl </span>
						<a
							href={line.path}
							className="break-all text-primary underline-offset-4 hover:underline"
						>
							{origin}
							{line.path}
						</a>
						<span className="text-muted-foreground"> — {line.desc}</span>
					</div>
				))}
			</CardContent>
		</Card>
	);
}

export interface CurlLine {
	path: string;
	desc: string;
}
