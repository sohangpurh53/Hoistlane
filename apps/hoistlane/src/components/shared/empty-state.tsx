import type { LucideIcon } from "lucide-react";
import { cn } from "~/lib/utils";

interface Props {
	icon?: LucideIcon;
	title: string;
	description?: React.ReactNode;
	/** One main action, usually a Button. */
	action?: React.ReactNode;
	className?: string;
}

export function EmptyState({
	icon: Icon,
	title,
	description,
	action,
	className,
}: Props) {
	return (
		<div
			className={cn(
				"flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-4 py-10 text-center sm:px-8 sm:py-14",
				className,
			)}
		>
			{Icon && (
				<div className="flex size-11 items-center justify-center rounded-full bg-muted">
					<Icon className="size-5 text-muted-foreground" aria-hidden />
				</div>
			)}
			<div className="flex max-w-md flex-col gap-1">
				<p className="text-sm font-medium text-foreground">{title}</p>
				{description && (
					<p className="text-sm text-muted-foreground">{description}</p>
				)}
			</div>
			{action && <div className="mt-1">{action}</div>}
		</div>
	);
}
