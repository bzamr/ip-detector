/** Label/value row used across the data cards; missing values dim to "—". */

import { cn } from "cn";

export function Field({
	label,
	value,
	valueClass,
}: {
	label: string;
	value: string | null | undefined;
	valueClass?: string;
}) {
	return (
		<div className="flex justify-between gap-4 border-b border-dashed py-1.5 last:border-b-0 max-[480px]:flex-col max-[480px]:gap-1.5">
			<span className="shrink-0 text-muted-foreground">{label}</span>
			<span
				className={cn(
					"break-words text-right max-[480px]:text-left",
					value ? "text-foreground" : "text-muted-foreground/50",
					valueClass,
				)}
			>
				{value || "—"}
			</span>
		</div>
	);
}

export function FieldList({ children }: { children: React.ReactNode }) {
	return <div className="text-xs/relaxed">{children}</div>;
}
