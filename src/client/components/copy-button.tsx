import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Clipboard copy button with a transient "Copied!" state. */
export function CopyButton({
	text,
	label = "Copy",
	size = "default",
}: {
	text: () => string;
	label?: string;
	size?: "default" | "sm";
}) {
	const [copied, setCopied] = useState(false);

	const copy = () => {
		navigator.clipboard
			.writeText(text())
			.then(() => {
				setCopied(true);
				setTimeout(() => setCopied(false), 1500);
			})
			.catch(() => {});
	};

	return (
		<Button variant="secondary" size={size} onClick={copy}>
			{copied ? "Copied!" : label}
		</Button>
	);
}
