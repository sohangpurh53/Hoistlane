import { Link } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { formatDistanceToNow } from "date-fns";
import { ArrowRight, ListTodo, Loader2, Server, XCircle } from "lucide-react";
import { useMemo } from "react";
import type { AppRouter } from "@/server/api/root";
import { EmptyState } from "~/components/shared/empty-state";
import { StatusBadge } from "~/components/shared/status-badge";
import { Button } from "~/components/ui/button";
import { getQueueJobState } from "~/lib/deployment-state";
import { api } from "~/utils/api";

type QueueRow =
	inferRouterOutputs<AppRouter>["deployment"]["queueList"][number];

const LOCAL_SERVER = "local";

function getJobLabel(row: QueueRow): string {
	const d = row.data as {
		applicationType?: string;
		applicationId?: string;
		composeId?: string;
		previewDeploymentId?: string;
		titleLog?: string;
	};
	if (!d) return String(row.id);
	if (d.titleLog) return d.titleLog;
	if (d.applicationId) return `Application ${d.applicationId.slice(0, 8)}…`;
	if (d.composeId) return `Compose ${d.composeId.slice(0, 8)}…`;
	if (d.previewDeploymentId)
		return `Preview ${d.previewDeploymentId.slice(0, 8)}…`;
	return `${d.applicationType ?? "Job"} ${String(row.id)}`;
}

function serverKey(row: QueueRow): string {
	const serverId = (row.data as { serverId?: unknown } | undefined)?.serverId;
	return typeof serverId === "string" && serverId ? serverId : LOCAL_SERVER;
}

function isWaiting(row: QueueRow) {
	return getQueueJobState(row.state) === "queued";
}

export function ShowQueueTable() {
	const { data: queueList, isLoading } = api.deployment.queueList.useQuery(
		undefined,
		{ refetchInterval: 3000 },
	);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: servers } = api.server.all.useQuery(undefined, {
		enabled: !!permissions?.server.read,
	});
	const utils = api.useUtils();
	const cancelApplication = api.application.cancelDeployment.useMutation({
		onSuccess: () => void utils.deployment.queueList.invalidate(),
	});
	const cancelCompose = api.compose.cancelDeployment.useMutation({
		onSuccess: () => void utils.deployment.queueList.invalidate(),
	});
	const isCancelling = cancelApplication.isPending || cancelCompose.isPending;

	const groups = useMemo(() => {
		const byServer = new Map<string, QueueRow[]>();
		for (const row of queueList ?? []) {
			const key = serverKey(row);
			byServer.set(key, [...(byServer.get(key) ?? []), row]);
		}
		return [...byServer.entries()]
			.map(([key, rows]) => {
				const waiting = rows
					.filter(isWaiting)
					.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
				const name =
					key === LOCAL_SERVER
						? "Hoistlane server"
						: (servers?.find((s) => s.serverId === key)?.name ??
							`Server ${key.slice(0, 8)}`);
				return { key, name, rows, waiting };
			})
			.sort((a, b) =>
				a.key === LOCAL_SERVER ? -1 : a.name.localeCompare(b.name),
			);
	}, [queueList, servers]);

	if (isLoading) {
		return (
			<div className="flex min-h-[30vh] items-center justify-center gap-2 text-muted-foreground">
				<Loader2 className="size-4 animate-spin" aria-hidden />
				Loading queue…
			</div>
		);
	}

	if (groups.length === 0) {
		return (
			<EmptyState
				icon={ListTodo}
				title="The queue is empty"
				description="Builds waiting for their turn show up here, grouped by server."
			/>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			{groups.map((group) => {
				const running = group.rows.filter(
					(row) => getQueueJobState(row.state) === "building",
				).length;
				return (
					<section
						key={group.key}
						aria-label={group.name}
						className="overflow-hidden rounded-xl border"
					>
						<header className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-3">
							<h3 className="flex items-center gap-2 text-sm font-medium">
								<Server className="size-4 text-muted-foreground" aria-hidden />
								{group.name}
							</h3>
							<span className="text-xs text-muted-foreground">
								{running} building · {group.waiting.length} waiting
							</span>
						</header>
						<ul className="divide-y">
							{group.rows.map((row) => {
								const d = (row.data ?? {}) as Record<string, unknown>;
								const position = group.waiting.indexOf(row);
								const kind = getQueueJobState(row.state);
								const href = row.servicePath?.href;
								const canCancel =
									isCloud &&
									row.state === "active" &&
									(typeof d.applicationId === "string" ||
										typeof d.composeId === "string");
								return (
									<li
										key={String(row.id)}
										className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center"
									>
										<div className="flex min-w-0 flex-1 flex-col gap-1">
											<div className="flex flex-wrap items-center gap-2">
												<StatusBadge
													status={kind}
													label={
														position >= 0
															? `Queued (${position + 1} of ${group.waiting.length})`
															: undefined
													}
												/>
												<span className="min-w-0 truncate text-sm font-medium">
													{getJobLabel(row)}
												</span>
											</div>
											<span className="text-xs text-muted-foreground">
												{typeof d.applicationType === "string"
													? `${d.applicationType} · `
													: ""}
												{row.timestamp
													? `added ${formatDistanceToNow(row.timestamp, { addSuffix: true })}`
													: ""}
											</span>
											{row.failedReason && (
												<span className="text-xs break-words text-destructive">
													{row.failedReason}
												</span>
											)}
										</div>
										<div className="flex shrink-0 items-center gap-1">
											{href && (
												<Button variant="ghost" size="sm" asChild>
													<Link to={href}>
														Service
														<ArrowRight aria-hidden />
													</Link>
												</Button>
											)}
											{canCancel && (
												<Button
													variant="ghost"
													size="sm"
													className="text-destructive hover:text-destructive"
													disabled={isCancelling}
													onClick={() => {
														if (typeof d.applicationId === "string") {
															void cancelApplication.mutateAsync({
																applicationId: d.applicationId,
															});
														} else if (typeof d.composeId === "string") {
															void cancelCompose.mutateAsync({
																composeId: d.composeId,
															});
														}
													}}
												>
													<XCircle aria-hidden />
													Cancel
												</Button>
											)}
										</div>
									</li>
								);
							})}
						</ul>
					</section>
				);
			})}
		</div>
	);
}
