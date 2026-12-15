import {
	Ban,
	CircleCheck,
	CircleDot,
	CircleX,
	Clock,
	Hourglass,
	Loader2,
	type LucideIcon,
	MemoryStick,
	Moon,
	Undo2,
} from "lucide-react";
import { cn } from "~/lib/utils";

export type StatusKind =
	| "running"
	| "done"
	| "building"
	| "queued"
	| "waiting-ram"
	| "oom"
	| "error"
	| "rolled-back"
	| "stopped"
	| "cancelled"
	| "sleeping";

type Tone = "success" | "info" | "warning" | "destructive" | "muted";

interface StatusStyle {
	label: string;
	icon: LucideIcon;
	tone: Tone;
	spin?: boolean;
}

export const STATUS_STYLES: Record<StatusKind, StatusStyle> = {
	running: { label: "Running", icon: CircleCheck, tone: "success" },
	done: { label: "Done", icon: CircleCheck, tone: "success" },
	building: { label: "Building", icon: Loader2, tone: "info", spin: true },
	queued: { label: "Queued", icon: Clock, tone: "muted" },
	"waiting-ram": { label: "Waiting for RAM", icon: Hourglass, tone: "warning" },
	oom: { label: "Out of memory", icon: MemoryStick, tone: "destructive" },
	error: { label: "Failed", icon: CircleX, tone: "destructive" },
	"rolled-back": { label: "Rolled back", icon: Undo2, tone: "warning" },
	stopped: { label: "Stopped", icon: CircleDot, tone: "muted" },
	cancelled: { label: "Cancelled", icon: Ban, tone: "muted" },
	sleeping: { label: "Sleeping", icon: Moon, tone: "info" },
};

const TONE_CLASSES: Record<Tone, { text: string; badge: string }> = {
	success: { text: "text-success", badge: "bg-success/10 border-success/30" },
	info: { text: "text-info", badge: "bg-info/10 border-info/30" },
	warning: { text: "text-warning", badge: "bg-warning/10 border-warning/30" },
	destructive: {
		text: "text-destructive",
		badge: "bg-destructive/10 border-destructive/30",
	},
	muted: { text: "text-muted-foreground", badge: "bg-muted border-border" },
};

/**
 * Maps the raw status strings stored for services and deployments to a badge kind.
 * A service in "running" state is mid-deploy in this codebase, so `context` decides
 * whether "running" means a live app or an active build.
 */
export function toStatusKind(
	status: string | null | undefined,
	context: "service" | "deployment" = "deployment",
): StatusKind {
	switch (status) {
		case "done":
			return context === "service" ? "running" : "done";
		case "running":
			return "building";
		case "error":
			return "error";
		case "cancelled":
			return "cancelled";
		case "queued":
			return "queued";
		case "waiting-ram":
		case "waiting_for_ram":
			return "waiting-ram";
		case "oom":
		case "out_of_memory":
			return "oom";
		case "rolled-back":
		case "rolled_back":
			return "rolled-back";
		case "sleeping":
			return "sleeping";
		default:
			return "stopped";
	}
}

interface Props {
	status: StatusKind;
	/** Overrides the default text, e.g. "Queued (2 of 3)". */
	label?: string;
	/** Dense lists can show the icon only; the text stays available to screen readers. */
	iconOnly?: boolean;
	className?: string;
}

export function StatusBadge({ status, label, iconOnly, className }: Props) {
	const style = STATUS_STYLES[status];
	const tone = TONE_CLASSES[style.tone];
	const Icon = style.icon;
	const text = label ?? style.label;

	if (iconOnly) {
		return (
			<span
				className={cn("inline-flex items-center", tone.text, className)}
				title={text}
			>
				<Icon
					className={cn("size-4", style.spin && "animate-spin")}
					aria-hidden
				/>
				<span className="sr-only">{text}</span>
			</span>
		);
	}

	return (
		<span
			className={cn(
				"inline-flex w-fit shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
				tone.badge,
				tone.text,
				className,
			)}
		>
			<Icon
				className={cn("size-3.5", style.spin && "animate-spin")}
				aria-hidden
			/>
			{text}
		</span>
	);
}
