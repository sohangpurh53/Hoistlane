import { Link, type LinkProps } from "@tanstack/react-router";
import copy from "copy-to-clipboard";
import {
	ArrowDownToLine,
	Check,
	Copy,
	Download,
	ExternalLink,
	Loader2,
	Search,
	TriangleAlert,
	WrapText,
	X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AnalyzeLogs } from "~/components/dashboard/docker/logs/analyze-logs";
import {
	getLogType,
	type LogLine,
	parseLogs,
} from "~/components/dashboard/docker/logs/utils";
import { VirtualLogList } from "~/components/dashboard/docker/logs/virtual-log-list";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { DateTooltip } from "~/components/shared/date-tooltip";
import { StatusBadge } from "~/components/shared/status-badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Toggle } from "~/components/ui/toggle";
import {
	formatDuration,
	getDeploymentState,
	summarizeDeployment,
} from "~/lib/deployment-state";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { DeploymentStatusCard } from "./deployment-status-card";

const EXTRA_LOGS_MARKER =
	"===================================EXTRA LOGS============================================";

export interface DeploymentLogData {
	deploymentId: string;
	title?: string | null;
	description?: string | null;
	status?: string | null;
	errorMessage?: string | null;
	logPath?: string | null;
	pid?: string | null;
	createdAt?: string | null;
	startedAt?: string | null;
	finishedAt?: string | null;
}

export interface DeploymentLogContext {
	/** Server that holds the log file; usually the build server. */
	logServerId?: string | null;
	serverName?: string | null;
	serviceName?: string | null;
	serviceLink?: LinkProps;
	service?: { type: "application" | "compose"; id: string };
}

function useDeploymentLogStream(
	logPath: string | null | undefined,
	serverId: string | null | undefined,
) {
	const [text, setText] = useState("");
	const [isConnected, setIsConnected] = useState(false);

	useEffect(() => {
		if (!logPath) return;
		setText("");
		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
		const params = new URLSearchParams({ logPath });
		if (serverId) params.set("serverId", serverId);
		const ws = new WebSocket(
			`${protocol}//${window.location.host}/listen-deployment?${params}`,
		);
		ws.onopen = () => setIsConnected(true);
		ws.onmessage = (event) => setText((current) => current + event.data);
		ws.onclose = () => setIsConnected(false);
		ws.onerror = () => setIsConnected(false);
		return () => {
			ws.close();
		};
	}, [logPath, serverId]);

	return { text, isConnected };
}

function downloadText(fileName: string, content: string) {
	const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = fileName;
	anchor.click();
	URL.revokeObjectURL(url);
}

function CancelDeploymentButton({
	deployment,
	service,
}: {
	deployment: DeploymentLogData;
	service?: DeploymentLogContext["service"];
}) {
	const killProcess = api.deployment.killProcess.useMutation();
	const killApplicationBuild = api.application.killBuild.useMutation();
	const killComposeBuild = api.compose.killBuild.useMutation();

	if (deployment.status !== "running" || (!deployment.pid && !service)) {
		return null;
	}

	const cancel = async () => {
		try {
			if (deployment.pid) {
				await killProcess.mutateAsync({
					deploymentId: deployment.deploymentId,
				});
			} else if (service?.type === "application") {
				await killApplicationBuild.mutateAsync({ applicationId: service.id });
			} else if (service?.type === "compose") {
				await killComposeBuild.mutateAsync({ composeId: service.id });
			}
			toast.success("Deployment cancelled");
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Could not cancel the build",
			);
		}
	};

	return (
		<ConfirmDialog
			level="low"
			title="Cancel this deployment?"
			description="The build process is stopped. The running version keeps serving traffic."
			confirmLabel="Cancel deployment"
			onConfirm={cancel}
		>
			<Button variant="outline" size="sm">
				<X aria-hidden />
				Cancel
			</Button>
		</ConfirmDialog>
	);
}

interface Props {
	deployment: DeploymentLogData;
	context: DeploymentLogContext;
	/** Shows a link to the full page; used when the view sits in a side panel. */
	fullPageLink?: LinkProps;
	className?: string;
}

export function DeploymentLogView({
	deployment,
	context,
	fullPageLink,
	className,
}: Props) {
	const { text, isConnected } = useDeploymentLogStream(
		deployment.logPath,
		context.logServerId,
	);
	const [search, setSearch] = useState("");
	const [wrap, setWrap] = useState(true);
	const [follow, setFollow] = useState(true);
	const [showExtraLogs, setShowExtraLogs] = useState(false);
	const [copied, setCopied] = useState(false);
	const [scrollRequest, setScrollRequest] = useState<{
		index: number;
		key: number;
	}>();
	const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	const allLines = useMemo(() => {
		const parsed = parseLogs(text);
		const markerIndex = parsed.findIndex((line) =>
			line.message.includes(EXTRA_LOGS_MARKER),
		);
		if (markerIndex === -1 || showExtraLogs) return parsed;
		return parsed.slice(0, markerIndex);
	}, [text, showExtraLogs]);
	const hasExtraLogs = useMemo(() => text.includes(EXTRA_LOGS_MARKER), [text]);

	const visibleLines = useMemo(() => {
		const term = search.trim().toLowerCase();
		if (!term) return allLines;
		return allLines.filter((line) => line.message.toLowerCase().includes(term));
	}, [allLines, search]);

	const fallbackLines = useMemo(
		() =>
			allLines.length === 0 ? parseLogs(deployment.errorMessage ?? "") : [],
		[allLines.length, deployment.errorMessage],
	);
	const lines = allLines.length > 0 ? visibleLines : fallbackLines;

	const firstErrorIndex = useMemo(
		() => lines.findIndex((line) => getLogType(line.message).type === "error"),
		[lines],
	);

	const kind = getDeploymentState(deployment, text);
	const summary = summarizeDeployment(deployment, text);
	const duration = formatDuration(deployment.startedAt, deployment.finishedAt);

	useEffect(() => () => clearTimeout(copiedTimer.current ?? undefined), []);

	const logAsText = () =>
		lines
			.map((line: LogLine) =>
				`${line.timestamp?.toISOString() ?? ""} ${line.message}`.trim(),
			)
			.join("\n");

	const handleCopy = () => {
		if (!copy(logAsText())) return;
		setCopied(true);
		clearTimeout(copiedTimer.current ?? undefined);
		copiedTimer.current = setTimeout(() => setCopied(false), 2000);
	};

	return (
		<div className={cn("flex min-h-0 flex-col gap-4", className)}>
			<div className="flex flex-col gap-3">
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
					<div aria-live="polite">
						<StatusBadge status={kind} />
					</div>
					{context.serviceName && (
						<span className="font-medium">{context.serviceName}</span>
					)}
					{deployment.title && (
						<span className="min-w-0 truncate text-sm text-muted-foreground">
							{deployment.title}
						</span>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
					{deployment.createdAt && <DateTooltip date={deployment.createdAt} />}
					{duration && <span>Took {duration}</span>}
					{context.serverName && <span>Server: {context.serverName}</span>}
					{deployment.description?.trim() && (
						<span className="font-mono break-all">
							{deployment.description}
						</span>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<CancelDeploymentButton
						deployment={deployment}
						service={context.service}
					/>
					<Button
						variant="outline"
						size="sm"
						onClick={handleCopy}
						disabled={lines.length === 0}
					>
						{copied ? <Check aria-hidden /> : <Copy aria-hidden />}
						{copied ? "Copied" : "Copy log"}
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={() =>
							downloadText(
								`deployment-${deployment.deploymentId}.log`,
								logAsText(),
							)
						}
						disabled={lines.length === 0}
					>
						<Download aria-hidden />
						Download
					</Button>
					<AnalyzeLogs logs={lines} context="build" />
					{context.serviceLink && (
						<Button variant="ghost" size="sm" asChild>
							<Link {...context.serviceLink}>Open service</Link>
						</Button>
					)}
					{fullPageLink && (
						<Button variant="ghost" size="sm" asChild>
							<Link {...fullPageLink}>
								<ExternalLink aria-hidden />
								Full page
							</Link>
						</Button>
					)}
				</div>
			</div>

			{summary && <DeploymentStatusCard summary={summary} />}

			<div className="flex flex-wrap items-center gap-2">
				<div className="relative min-w-0 flex-1 basis-48">
					<Search
						aria-hidden
						className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
					/>
					<Input
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Search the log"
						aria-label="Search the log"
						className="pl-8"
					/>
				</div>
				<Toggle
					variant="outline"
					pressed={wrap}
					onPressedChange={setWrap}
					aria-label="Wrap long lines"
				>
					<WrapText aria-hidden />
					<span className="max-sm:sr-only">Wrap</span>
				</Toggle>
				<Toggle
					variant="outline"
					pressed={follow}
					onPressedChange={setFollow}
					aria-label="Follow new lines"
				>
					<ArrowDownToLine aria-hidden />
					<span className="max-sm:sr-only">Follow</span>
				</Toggle>
				<Button
					variant="outline"
					onClick={() => {
						setFollow(false);
						setScrollRequest({ index: firstErrorIndex, key: Date.now() });
					}}
					disabled={firstErrorIndex === -1}
				>
					<TriangleAlert aria-hidden />
					<span className="max-sm:sr-only">First error</span>
				</Button>
				{hasExtraLogs && (
					<Toggle
						variant="outline"
						pressed={showExtraLogs}
						onPressedChange={setShowExtraLogs}
					>
						Extra logs
					</Toggle>
				)}
			</div>
			<p className="sr-only" aria-live="polite">
				{search.trim()
					? `${visibleLines.length} matching lines`
					: isConnected
						? ""
						: "Log stream closed"}
			</p>

			<VirtualLogList
				logs={lines}
				noTimestamp
				searchTerm={search}
				follow={follow}
				onFollowChange={setFollow}
				scrollRequest={scrollRequest}
				className={cn(
					"min-h-64 flex-1 bg-background",
					!wrap &&
						"overflow-x-auto [&_.whitespace-pre-wrap]:break-normal [&_.whitespace-pre-wrap]:whitespace-pre",
				)}
			>
				<div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
					{deployment.logPath ? (
						<>
							<Loader2 className="size-4 animate-spin" aria-hidden />
							Loading log…
						</>
					) : (
						"This deployment has no log."
					)}
				</div>
			</VirtualLogList>
		</div>
	);
}
