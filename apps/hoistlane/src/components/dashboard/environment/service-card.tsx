import { Link } from "@tanstack/react-router";
import {
	Ban,
	CircuitBoard,
	GlobeIcon,
	Play,
	RefreshCw,
	ServerIcon,
	Trash2,
} from "lucide-react";
import {
	LibsqlIcon,
	MariadbIcon,
	MongodbIcon,
	MysqlIcon,
	PostgresqlIcon,
	RedisIcon,
} from "~/components/icons/data-tools-icons";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { StatusBadge, toStatusKind } from "~/components/shared/status-badge";
import { Checkbox } from "~/components/ui/checkbox";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuLabel,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "~/components/ui/context-menu";
import { cn } from "~/lib/utils";
import type { EnvironmentService } from "./environment-services";

const DATABASE_ICONS = {
	postgres: PostgresqlIcon,
	redis: RedisIcon,
	mariadb: MariadbIcon,
	mongo: MongodbIcon,
	mysql: MysqlIcon,
	libsql: LibsqlIcon,
} as const;

const TYPE_LABELS: Record<EnvironmentService["type"], string> = {
	application: "App",
	compose: "Compose",
	postgres: "PostgreSQL",
	mysql: "MySQL",
	mariadb: "MariaDB",
	mongo: "MongoDB",
	redis: "Redis",
	libsql: "libSQL",
};

function ServiceTypeIcon({ service }: { service: EnvironmentService }) {
	if (service.type === "application" || service.type === "compose") {
		if (service.icon) {
			return (
				<img
					src={service.icon}
					alt=""
					className="size-7 rounded-sm object-contain"
				/>
			);
		}
		const Icon = service.type === "application" ? GlobeIcon : CircuitBoard;
		return <Icon aria-hidden className="size-6" />;
	}
	const Icon = DATABASE_ICONS[service.type];
	return <Icon className="size-7" />;
}

export type ServiceQuickAction = "start" | "stop" | "deploy";

interface Props {
	service: EnvironmentService;
	href: string;
	selected: boolean;
	onToggleSelect: () => void;
	onAction: (action: ServiceQuickAction) => void;
	onDelete: () => void;
	canDelete: boolean;
}

export function EnvironmentServiceCard({
	service,
	href,
	selected,
	onToggleSelect,
	onAction,
	onDelete,
	canDelete,
}: Props) {
	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>
				<li
					className={cn(
						"group relative flex min-w-0 flex-col gap-4 rounded-xl border bg-background p-4 transition-colors hover:bg-muted/40",
						selected && "border-brand ring-1 ring-brand",
					)}
				>
					<div className="flex min-w-0 items-start gap-3">
						<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
							<ServiceTypeIcon service={service} />
						</div>
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<Link
								to={href}
								className="truncate rounded-sm font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
								title={service.name}
							>
								{service.name}
							</Link>
							<span className="text-xs text-muted-foreground">
								{TYPE_LABELS[service.type]}
							</span>
						</div>
						<Checkbox
							checked={selected}
							onCheckedChange={onToggleSelect}
							aria-label={`Select ${service.name}`}
							className={cn(
								"relative z-10 size-5 transition-opacity",
								!selected &&
									"md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100",
							)}
						/>
					</div>
					{service.description && (
						<p className="line-clamp-2 text-sm text-muted-foreground wrap-anywhere">
							{service.description}
						</p>
					)}
					<div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
						<StatusBadge status={toStatusKind(service.status, "service")} />
						<div className="flex min-w-0 items-center gap-3">
							{service.serverName && (
								<span className="flex min-w-0 items-center gap-1">
									<ServerIcon aria-hidden className="size-3 shrink-0" />
									<span className="truncate">{service.serverName}</span>
								</span>
							)}
							<span className="relative z-10">
								<DateTooltip date={service.createdAt}>Created</DateTooltip>
							</span>
						</div>
					</div>
				</li>
			</ContextMenuTrigger>
			{service.type !== "libsql" && (
				<ContextMenuContent className="w-48">
					<ContextMenuLabel className="truncate">
						{service.name}
					</ContextMenuLabel>
					<ContextMenuSeparator />
					<ContextMenuItem onClick={() => onAction("deploy")}>
						<RefreshCw aria-hidden className="size-4" />
						Deploy
					</ContextMenuItem>
					<ContextMenuItem onClick={() => onAction("start")}>
						<Play aria-hidden className="size-4" />
						Start
					</ContextMenuItem>
					<ContextMenuItem onClick={() => onAction("stop")}>
						<Ban aria-hidden className="size-4" />
						Stop
					</ContextMenuItem>
					{canDelete && (
						<>
							<ContextMenuSeparator />
							<ContextMenuItem variant="destructive" onClick={onDelete}>
								<Trash2 aria-hidden className="size-4" />
								Delete
							</ContextMenuItem>
						</>
					)}
				</ContextMenuContent>
			)}
		</ContextMenu>
	);
}
