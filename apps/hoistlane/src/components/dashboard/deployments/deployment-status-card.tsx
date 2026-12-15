import { STATUS_STYLES } from "~/components/shared/status-badge";
import type { DeploymentSummary } from "~/lib/deployment-state";
import { cn } from "~/lib/utils";

const TONE_CLASSES = {
	success: "border-success/30 bg-success/10",
	info: "border-info/30 bg-info/10",
	warning: "border-warning/40 bg-warning/10",
	destructive: "border-destructive/40 bg-destructive/10",
	muted: "border-border bg-muted",
} as const;

const ICON_CLASSES = {
	success: "text-success",
	info: "text-info",
	warning: "text-warning",
	destructive: "text-destructive",
	muted: "text-muted-foreground",
} as const;

export function DeploymentStatusCard({
	summary,
	children,
}: {
	summary: DeploymentSummary;
	/** Extra actions, e.g. links to server settings. */
	children?: React.ReactNode;
}) {
	const style = STATUS_STYLES[summary.kind];
	const Icon = style.icon;

	return (
		<div
			role="status"
			className={cn(
				"flex gap-3 rounded-lg border p-3 sm:p-4",
				TONE_CLASSES[style.tone],
			)}
		>
			<Icon
				aria-hidden
				className={cn(
					"mt-0.5 size-5 shrink-0",
					ICON_CLASSES[style.tone],
					style.spin && "animate-spin",
				)}
			/>
			<div className="flex min-w-0 flex-col gap-1">
				<p className="text-sm font-medium text-foreground">{summary.title}</p>
				{summary.detail && (
					<p className="text-sm break-words whitespace-pre-wrap text-muted-foreground">
						{summary.detail}
					</p>
				)}
				{children}
			</div>
		</div>
	);
}
