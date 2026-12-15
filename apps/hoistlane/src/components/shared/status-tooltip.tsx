import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

interface Props {
	status:
		| "running"
		| "error"
		| "done"
		| "idle"
		| "cancelled"
		| undefined
		| null;
	className?: string;
}

const STATUS_LABELS = {
	idle: "Idle",
	error: "Error",
	done: "Done",
	running: "Running",
	cancelled: "Cancelled",
} as const;

export const StatusTooltip = ({ status, className }: Props) => {
	const label = status ? STATUS_LABELS[status] : undefined;
	return (
		<TooltipProvider delayDuration={0}>
			<Tooltip>
				<TooltipTrigger>
					{label && <span className="sr-only">Status: {label}</span>}
					{status === "idle" && (
						<div
							className={cn(
								"size-3.5 rounded-full bg-muted-foreground dark:bg-card",
								className,
							)}
						/>
					)}
					{status === "error" && (
						<div
							className={cn("size-3.5 rounded-full bg-destructive", className)}
						/>
					)}
					{status === "done" && (
						<div
							className={cn("size-3.5 rounded-full bg-success", className)}
						/>
					)}
					{status === "cancelled" && (
						<div
							className={cn(
								"size-3.5 rounded-full bg-muted-foreground",
								className,
							)}
						/>
					)}
					{status === "running" && (
						<div
							className={cn("size-3.5 rounded-full bg-warning", className)}
						/>
					)}
				</TooltipTrigger>
				<TooltipContent align="center">
					<span>{label}</span>
				</TooltipContent>
			</Tooltip>
		</TooltipProvider>
	);
};
