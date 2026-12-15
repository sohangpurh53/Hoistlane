import {
	Ban,
	CheckCircle2,
	Ellipsis,
	Hammer,
	type LucideIcon,
	RefreshCcw,
	Rocket,
	Terminal,
	TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
	type LogLine,
	parseLogs,
} from "~/components/dashboard/docker/logs/utils";
import { DockerTerminalModal } from "~/components/dashboard/settings/web-server/docker-terminal-modal";
import {
	ConfirmDialog,
	type ConfirmLevel,
} from "~/components/shared/confirm-dialog";
import { DrawerLogs } from "~/components/shared/drawer-logs";
import { MobileActionBar } from "~/components/shared/mobile-action-bar";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import type { ServiceKind } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export interface ServiceAction {
	id: string;
	label: string;
	icon: LucideIcon;
	confirmTitle: string;
	confirmDescription: string;
	level?: ConfirmLevel;
	run: () => Promise<unknown>;
	successMessage: string;
	isPending?: boolean;
}

interface BarProps {
	primary?: ServiceAction;
	actions: ServiceAction[];
	terminal?: {
		appName: string;
		serverId?: string | null;
		serviceId: string;
		appType?: "stack" | "docker-compose";
	};
	/** Opens Settings → Danger zone, where transfer and delete live. */
	onOpenDangerZone?: () => void;
}

/**
 * Deploy plus a ⋯ menu for the other lifecycle actions. On phones the bar sticks to
 * the bottom of the screen so Deploy stays in reach while scrolling.
 */
export function ServiceActionBar({
	primary,
	actions,
	terminal,
	onOpenDangerZone,
}: BarProps) {
	const [pending, setPending] = useState<ServiceAction | null>(null);

	const runAction = async (action: ServiceAction) => {
		try {
			await action.run();
			toast.success(action.successMessage);
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : `${action.label} failed`,
			);
		}
	};

	const hasMenu = actions.length > 0 || !!onOpenDangerZone;
	if (!primary && !hasMenu && !terminal) return null;

	return (
		<MobileActionBar className="md:justify-end">
			{primary && (
				<Button
					className="max-md:flex-1"
					isLoading={primary.isPending}
					onClick={() => setPending(primary)}
				>
					{!primary.isPending && <primary.icon aria-hidden />}
					{primary.label}
				</Button>
			)}
			{terminal && (
				<DockerTerminalModal
					appName={terminal.appName}
					serverId={terminal.serverId ?? ""}
					serviceId={terminal.serviceId}
					appType={terminal.appType}
				>
					<Button variant="outline" aria-label="Open terminal">
						<Terminal aria-hidden />
						<span className="max-sm:sr-only">Terminal</span>
					</Button>
				</DockerTerminalModal>
			)}
			{hasMenu && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="outline" size="icon" aria-label="More actions">
							<Ellipsis aria-hidden />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-48">
						{actions.map((action) => (
							<DropdownMenuItem
								key={action.id}
								disabled={action.isPending}
								onSelect={() => setPending(action)}
							>
								<action.icon aria-hidden />
								{action.label}
							</DropdownMenuItem>
						))}
						{onOpenDangerZone && (
							<>
								{actions.length > 0 && <DropdownMenuSeparator />}
								<DropdownMenuItem onSelect={onOpenDangerZone}>
									<TriangleAlert aria-hidden />
									Transfer or delete…
								</DropdownMenuItem>
							</>
						)}
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			<ConfirmDialog
				open={!!pending}
				onOpenChange={(open) => !open && setPending(null)}
				level={pending?.level ?? "low"}
				title={pending?.confirmTitle ?? ""}
				description={pending?.confirmDescription}
				confirmLabel={pending?.label}
				onConfirm={() => (pending ? runAction(pending) : undefined)}
			/>
		</MobileActionBar>
	);
}

function lifecycleActions(opts: {
	noun: string;
	isStopped: boolean;
	start: () => Promise<unknown>;
	stop: () => Promise<unknown>;
	reload?: () => Promise<unknown>;
	rebuild?: () => Promise<unknown>;
	rebuildDescription?: string;
	pending: { start?: boolean; stop?: boolean; reload?: boolean };
}): ServiceAction[] {
	const actions: ServiceAction[] = [];
	if (opts.rebuild) {
		actions.push({
			id: "rebuild",
			label: "Rebuild",
			icon: Hammer,
			confirmTitle: `Rebuild this ${opts.noun}?`,
			confirmDescription:
				opts.rebuildDescription ??
				"Builds again from the current source without pulling new code.",
			run: opts.rebuild,
			successMessage: "Rebuild started",
		});
	}
	if (opts.reload) {
		actions.push({
			id: "reload",
			label: "Reload",
			icon: RefreshCcw,
			confirmTitle: `Reload this ${opts.noun}?`,
			confirmDescription: "Restarts the containers without building again.",
			run: opts.reload,
			successMessage: `${opts.noun[0]?.toUpperCase()}${opts.noun.slice(1)} reloaded`,
			isPending: opts.pending.reload,
		});
	}
	actions.push(
		opts.isStopped
			? {
					id: "start",
					label: "Start",
					icon: CheckCircle2,
					confirmTitle: `Start this ${opts.noun}?`,
					confirmDescription:
						"Starts the containers from the last successful build.",
					run: opts.start,
					successMessage: `${opts.noun[0]?.toUpperCase()}${opts.noun.slice(1)} started`,
					isPending: opts.pending.start,
				}
			: {
					id: "stop",
					label: "Stop",
					icon: Ban,
					level: "medium",
					confirmTitle: `Stop this ${opts.noun}?`,
					confirmDescription:
						"It stops serving traffic until you start it again.",
					run: opts.stop,
					successMessage: `${opts.noun[0]?.toUpperCase()}${opts.noun.slice(1)} stopped`,
					isPending: opts.pending.stop,
				},
	);
	return actions;
}

interface HeaderActionProps {
	id: string;
	onOpenDangerZone?: () => void;
	onDeployed?: () => void;
}

export function ApplicationHeaderActions({
	id,
	onOpenDangerZone,
	onDeployed,
}: HeaderActionProps) {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data, refetch } = api.application.one.useQuery({ applicationId: id });
	const deploy = api.application.deploy.useMutation();
	const redeploy = api.application.redeploy.useMutation();
	const reload = api.application.reload.useMutation();
	const start = api.application.start.useMutation();
	const stop = api.application.stop.useMutation();

	if (!data) return null;
	const canDeploy = !!permissions?.deployment.create;
	const after = async () => {
		await refetch();
	};

	return (
		<ServiceActionBar
			primary={
				canDeploy
					? {
							id: "deploy",
							label: "Deploy",
							icon: Rocket,
							confirmTitle: "Deploy this application?",
							confirmDescription:
								"Pulls the latest source and runs a full build.",
							isPending: data.applicationStatus === "running",
							run: async () => {
								await deploy.mutateAsync({ applicationId: id });
								await after();
								onDeployed?.();
							},
							successMessage: "Deployment started",
						}
					: undefined
			}
			actions={
				canDeploy
					? lifecycleActions({
							noun: "application",
							isStopped: data.applicationStatus === "idle",
							rebuild: async () => {
								await redeploy.mutateAsync({ applicationId: id });
								await after();
								onDeployed?.();
							},
							reload: async () => {
								await reload.mutateAsync({
									applicationId: id,
									appName: data.appName,
								});
								await after();
							},
							start: async () => {
								await start.mutateAsync({ applicationId: id });
								await after();
							},
							stop: async () => {
								await stop.mutateAsync({ applicationId: id });
								await after();
							},
							pending: {
								start: start.isPending,
								stop: stop.isPending,
								reload: reload.isPending,
							},
						})
					: []
			}
			terminal={{
				appName: data.appName,
				serverId: data.serverId,
				serviceId: id,
			}}
			onOpenDangerZone={onOpenDangerZone}
		/>
	);
}

export function ComposeHeaderActions({
	id,
	onOpenDangerZone,
	onDeployed,
}: HeaderActionProps) {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data, refetch } = api.compose.one.useQuery({ composeId: id });
	const deploy = api.compose.deploy.useMutation();
	const redeploy = api.compose.redeploy.useMutation();
	const start = api.compose.start.useMutation();
	const stop = api.compose.stop.useMutation();

	if (!data) return null;
	const canDeploy = !!permissions?.deployment.create;
	const after = async () => {
		await refetch();
	};

	return (
		<ServiceActionBar
			primary={
				canDeploy
					? {
							id: "deploy",
							label: "Deploy",
							icon: Rocket,
							confirmTitle: "Deploy this compose?",
							confirmDescription:
								"Pulls the latest source and starts every service in it.",
							isPending: data.composeStatus === "running",
							run: async () => {
								await deploy.mutateAsync({ composeId: id });
								await after();
								onDeployed?.();
							},
							successMessage: "Deployment started",
						}
					: undefined
			}
			actions={
				canDeploy
					? lifecycleActions({
							noun: "compose",
							isStopped: data.composeStatus === "idle",
							rebuild: async () => {
								await redeploy.mutateAsync({ composeId: id });
								await after();
								onDeployed?.();
							},
							start: async () => {
								await start.mutateAsync({ composeId: id });
								await after();
							},
							stop: async () => {
								await stop.mutateAsync({ composeId: id });
								await after();
							},
							pending: { start: start.isPending, stop: stop.isPending },
						})
					: []
			}
			terminal={{
				appName: data.appName,
				serverId: data.serverId,
				serviceId: id,
				appType: data.composeType ?? "docker-compose",
			}}
			onOpenDangerZone={onOpenDangerZone}
		/>
	);
}

export type DatabaseKind = Exclude<ServiceKind, "application" | "compose">;

interface DatabaseRouter {
	one: {
		useQuery: (input: Record<string, string>) => {
			data?: {
				appName: string;
				serverId?: string | null;
				applicationStatus?: string | null;
			};
			refetch: () => Promise<unknown>;
		};
	};
	reload: MutationHook;
	start: MutationHook;
	stop: MutationHook;
	deployWithLogs: {
		useSubscription: (
			input: Record<string, string>,
			opts: {
				enabled: boolean;
				onData: (log: string) => void;
				onError: (error: unknown) => void;
			},
		) => unknown;
	};
}

type MutationHook = {
	useMutation: () => {
		mutateAsync: (input: Record<string, string>) => Promise<unknown>;
		isPending: boolean;
	};
};

/**
 * The six database routers share the same procedures and differ only in the id key,
 * so one component serves them all. `kind` never changes for a mounted page, which
 * keeps the hook order stable.
 */
export function DatabaseHeaderActions({
	kind,
	id,
	onOpenDangerZone,
}: HeaderActionProps & { kind: DatabaseKind }) {
	const router = api[kind] as unknown as DatabaseRouter;
	const idKey = `${kind}Id`;
	const input = { [idKey]: id };
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data, refetch } = router.one.useQuery(input);
	const reload = router.reload.useMutation();
	const start = router.start.useMutation();
	const stop = router.stop.useMutation();
	const [isDeploying, setIsDeploying] = useState(false);
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [logs, setLogs] = useState<LogLine[]>([]);

	router.deployWithLogs.useSubscription(input, {
		enabled: isDeploying,
		onData(log) {
			setDrawerOpen(true);
			if (log === "Deployment completed successfully!") setIsDeploying(false);
			setLogs((previous) => [...previous, ...parseLogs(log)]);
		},
		onError() {
			setIsDeploying(false);
		},
	});

	if (!data) return null;
	const canDeploy = !!permissions?.deployment.create;

	return (
		<>
			<ServiceActionBar
				primary={
					canDeploy
						? {
								id: "deploy",
								label: "Deploy",
								icon: Rocket,
								confirmTitle: "Deploy this database?",
								confirmDescription:
									"Pulls the image and creates or updates the database container.",
								isPending: isDeploying || data.applicationStatus === "running",
								run: async () => {
									setLogs([]);
									setIsDeploying(true);
								},
								successMessage: "Deployment started",
							}
						: undefined
				}
				actions={
					canDeploy
						? lifecycleActions({
								noun: "database",
								isStopped: data.applicationStatus === "idle",
								reload: async () => {
									await reload.mutateAsync({ ...input, appName: data.appName });
									await refetch();
								},
								start: async () => {
									await start.mutateAsync(input);
									await refetch();
								},
								stop: async () => {
									await stop.mutateAsync(input);
									await refetch();
								},
								pending: {
									start: start.isPending,
									stop: stop.isPending,
									reload: reload.isPending,
								},
							})
						: []
				}
				terminal={{
					appName: data.appName,
					serverId: data.serverId,
					serviceId: id,
				}}
				onOpenDangerZone={onOpenDangerZone}
			/>
			<DrawerLogs
				isOpen={drawerOpen}
				onClose={() => {
					setDrawerOpen(false);
					setLogs([]);
					setIsDeploying(false);
					void refetch();
				}}
				filteredLogs={logs}
			/>
		</>
	);
}
