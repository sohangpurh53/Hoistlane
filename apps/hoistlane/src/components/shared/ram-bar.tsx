import { cn } from "~/lib/utils";

export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
	const units = ["B", "KB", "MB", "GB", "TB"];
	const exponent = Math.min(
		Math.floor(Math.log(bytes) / Math.log(1024)),
		units.length - 1,
	);
	const value = bytes / 1024 ** exponent;
	return `${value >= 10 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

interface Segment {
	label: string;
	bytes: number;
	className: string;
	/** Visual pattern so segments can be told apart without colour. */
	pattern?: "solid" | "striped";
}

interface Props {
	totalBytes: number;
	appsBytes: number;
	/** Name of the main segment; host totals use "In use" since they include the OS. */
	appsLabel?: string;
	buildsBytes?: number;
	swap?: { usedBytes: number; totalBytes: number };
	label?: string;
	className?: string;
}

const STRIPES =
	"bg-[repeating-linear-gradient(45deg,transparent_0_4px,rgb(255_255_255/0.35)_4px_8px)]";

function percent(part: number, total: number) {
	if (total <= 0) return 0;
	return Math.min(100, Math.max(0, (part / total) * 100));
}

export function RamBar({
	totalBytes,
	appsBytes,
	appsLabel = "Apps",
	buildsBytes,
	swap,
	label = "RAM",
	className,
}: Props) {
	const used = Math.min(totalBytes, appsBytes + (buildsBytes ?? 0));
	const free = Math.max(0, totalBytes - used);
	const segments: Segment[] = [
		{ label: appsLabel, bytes: appsBytes, className: "bg-info" },
	];
	if (buildsBytes !== undefined) {
		segments.push({
			label: "Builds",
			bytes: buildsBytes,
			className: "bg-warning",
			pattern: "striped",
		});
	}
	const summary = `${label}: ${formatBytes(used)} of ${formatBytes(totalBytes)} used, ${formatBytes(free)} free`;

	return (
		<div className={cn("flex flex-col gap-2", className)}>
			<div className="flex items-baseline justify-between gap-2 text-sm">
				<span className="font-medium">{label}</span>
				<span className="tabular-nums text-muted-foreground">
					{formatBytes(used)} / {formatBytes(totalBytes)}
				</span>
			</div>
			<div
				role="img"
				aria-label={summary}
				className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
			>
				{segments.map((segment) =>
					segment.bytes > 0 ? (
						<div
							key={segment.label}
							className={cn(
								"h-full",
								segment.className,
								segment.pattern === "striped" && STRIPES,
							)}
							style={{ width: `${percent(segment.bytes, totalBytes)}%` }}
						/>
					) : null,
				)}
			</div>
			<ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
				{segments.map((segment) => (
					<li key={segment.label} className="flex items-center gap-1.5">
						<span
							aria-hidden
							className={cn(
								"size-2.5 rounded-sm",
								segment.className,
								segment.pattern === "striped" && STRIPES,
							)}
						/>
						{segment.label}{" "}
						<span className="tabular-nums">{formatBytes(segment.bytes)}</span>
					</li>
				))}
				<li className="flex items-center gap-1.5">
					<span aria-hidden className="size-2.5 rounded-sm border bg-muted" />
					Free <span className="tabular-nums">{formatBytes(free)}</span>
				</li>
			</ul>
			{swap && swap.totalBytes > 0 && (
				<div className="flex flex-col gap-1">
					<div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
						<span>Swap</span>
						<span className="tabular-nums">
							{formatBytes(swap.usedBytes)} / {formatBytes(swap.totalBytes)}
						</span>
					</div>
					<div
						role="img"
						aria-label={`Swap: ${formatBytes(swap.usedBytes)} of ${formatBytes(swap.totalBytes)} used`}
						className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
					>
						<div
							className="h-full bg-muted-foreground/60"
							style={{
								width: `${percent(swap.usedBytes, swap.totalBytes)}%`,
							}}
						/>
					</div>
				</div>
			)}
		</div>
	);
}
