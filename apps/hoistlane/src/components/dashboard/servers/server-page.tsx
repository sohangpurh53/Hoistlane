import { Link, useNavigate } from "@tanstack/react-router";
import copy from "copy-to-clipboard";
import { format } from "date-fns";
import {
	BarChartHorizontalBigIcon,
	ChevronLeft,
	Copy,
	Pencil,
	ServerIcon,
	ServerOff,
	Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import { ShowHealth } from "~/components/dashboard/docker/health/show-health";
import { BuildMemory } from "~/components/dashboard/settings/servers/actions/build-memory";
import { BuildsConcurrency } from "~/components/dashboard/settings/servers/actions/builds-concurrency";
import { ResourceLimits } from "~/components/dashboard/settings/servers/actions/resource-limits";
import { ServerMaintenanceActions } from "~/components/dashboard/settings/servers/actions/show-server-actions";
import { ToggleRemoteServersOnly } from "~/components/dashboard/settings/servers/actions/toggle-remote-servers-only";
import { DeleteServerModal } from "~/components/dashboard/settings/servers/delete-server-modal";
import { HandleServers } from "~/components/dashboard/settings/servers/handle-servers";
import { ServerSecurityPanel } from "~/components/dashboard/settings/servers/security/show-server-security";
import { SetupServerPanel } from "~/components/dashboard/settings/servers/setup-server";
import { ShowMonitoringModal } from "~/components/dashboard/settings/servers/show-monitoring-modal";
import { WebDomain } from "~/components/dashboard/settings/web-domain";
import { WebServer } from "~/components/dashboard/settings/web-server";
import { ServerTerminalPanel } from "~/components/dashboard/settings/web-server/terminal-modal";
import { EmptyState } from "~/components/shared/empty-state";
import {
	type ResponsiveTab,
	ResponsiveTabs,
} from "~/components/shared/responsive-tabs";
import { StatusBadge } from "~/components/shared/status-badge";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	LOCAL_SERVER_ID,
	resolveServerTab,
	SERVER_TAB_LABELS,
	type ServerTab,
	serverTabsFor,
} from "~/lib/server-tabs";
import { api } from "~/utils/api";
import { ServerMemory } from "./server-memory";

function Section({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	children: React.ReactNode;
}) {
	return (
		<section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background p-4">
			<div className="flex flex-col gap-0.5">
				<h2 className="text-base font-semibold">{title}</h2>
				{description && (
					<p className="text-sm text-muted-foreground">{description}</p>
				)}
			</div>
			{children}
		</section>
	);
}

function Details({ items }: { items: [string, React.ReactNode][] }) {
	return (
		<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
			{items.map(([label, value]) => (
				<div key={label} className="contents">
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="min-w-0 break-words">{value}</dd>
				</div>
			))}
		</dl>
	);
}

function CopyValue({ value }: { value: string }) {
	return (
		<span className="inline-flex items-center gap-1 font-mono">
			{value}
			<Button
				variant="ghost"
				size="icon"
				className="size-7"
				aria-label="Copy"
				onClick={() => {
					copy(value);
					toast.success("Copied");
				}}
			>
				<Copy aria-hidden className="size-3.5" />
			</Button>
		</span>
	);
}

function BuildsTab({ serverId }: { serverId?: string }) {
	return (
		<div className="flex flex-col gap-4">
			<Section
				title="Concurrent builds"
				description="How many deployments can build at the same time. Builds of the same service always run one after another. Each build uses its own CPU, memory and disk, so raise this only if the machine can take it."
			>
				<BuildsConcurrency serverId={serverId} />
			</Section>
			<Section
				title="Free RAM before builds"
				description="A build waits until this much RAM is free, checking every 15 seconds. If it is still not free after the wait time, the deployment fails with a clear message. Set the RAM to 0 to turn the check off."
			>
				<BuildMemory serverId={serverId} />
			</Section>
			<Section
				title="Memory caps and limits"
				description="Build cap: the most RAM one build may use (0 = no cap; Heroku and Paketo builds can't be capped). New app limit: given to new apps and databases (0 = none). Reserve: RAM kept free for Hoistlane, Docker and builds."
			>
				<ResourceLimits serverId={serverId} />
			</Section>
		</div>
	);
}

function LocalWebServerTab() {
	const { data: user } = api.user.get.useQuery();
	return (
		<div className="flex flex-col gap-4">
			<WebDomain />
			<WebServer />
			<Section
				title="Deployment restrictions"
				description="Control where services can be deployed."
			>
				<ToggleRemoteServersOnly />
			</Section>
			<ShowBackups
				id={user?.userId ?? ""}
				databaseType="web-server"
				backupType="database"
			/>
		</div>
	);
}

interface Props {
	serverId: string;
	tab?: string;
	setupStep?: string;
}

export function ServerPage({ serverId, tab, setupStep }: Props) {
	const navigate = useNavigate();
	const isLocal = serverId === LOCAL_SERVER_ID;
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const {
		data: server,
		isPending,
		isError,
	} = api.server.one.useQuery(
		{ serverId },
		{ enabled: !isLocal, retry: false },
	);
	const { data: webServer } = api.settings.getWebServerSettings.useQuery(
		undefined,
		{ enabled: isLocal },
	);
	const { data: version } = api.settings.getHoistlaneVersion.useQuery(
		undefined,
		{ enabled: isLocal },
	);

	if (!isLocal && (isError || (!isPending && !server))) {
		return (
			<EmptyState
				icon={ServerOff}
				title="Server not found"
				description="It may have been deleted, or you don't have access to it."
				action={
					<Button variant="outline" asChild>
						<Link to="/dashboard/servers">Back to servers</Link>
					</Button>
				}
			/>
		);
	}

	const hasSshKey = !!server?.sshKeyId;
	const isBuildServer = server?.serverType === "build";
	const isActive = isLocal || server?.serverStatus === "active";
	const canEditServer = isLocal
		? !!permissions?.organization.update
		: !!permissions?.server.create;
	const canReadHealth =
		!!permissions?.docker.read &&
		!!permissions?.server.read &&
		(isLocal || hasSshKey);
	const available = serverTabsFor({
		isLocal,
		isCloud: !!isCloud,
		isBuildServer,
		hasSshKey,
		canReadHealth,
		canUseTerminal: !!permissions?.server.terminal,
		canEditServer,
	});
	const active = resolveServerTab(tab, available);
	const remoteId = isLocal ? undefined : serverId;
	const name = isLocal ? "Hoistlane server" : (server?.name ?? "Server");
	const ip = isLocal ? webServer?.serverIp : server?.ipAddress;
	const monitoringUrl =
		server && isCloud && hasSshKey && !isBuildServer
			? `http://${server.ipAddress}:${server.metricsConfig?.server?.port}/metrics`
			: null;

	const content: Record<ServerTab, React.ReactNode> = {
		overview: (
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Section title="Details">
					<Details
						items={[
							...(ip
								? ([["IP address", <CopyValue key="ip" value={ip} />]] as [
										string,
										React.ReactNode,
									][])
								: []),
							...(isLocal
								? ([["Version", version ?? "—"]] as [string, React.ReactNode][])
								: ([
										[
											"SSH",
											`${server?.username}@${server?.ipAddress}:${server?.port}`,
										],
										["SSH key", hasSshKey ? "Set" : "Not set"],
										["Role", isBuildServer ? "Builds only" : "Deployments"],
										[
											"Added",
											server?.createdAt
												? format(new Date(server.createdAt), "PPp")
												: "—",
										],
									] as [string, React.ReactNode][])),
						]}
					/>
				</Section>
				{canReadHealth && isActive && (
					<Section
						title="Memory"
						description="Live from the server, with swap when it has any."
					>
						<ServerMemory serverId={remoteId} enabled />
					</Section>
				)}
				{!isLocal && hasSshKey && !isBuildServer && canEditServer && (
					<Section
						title="Maintenance"
						description="Reload Traefik, clean Docker storage and turn on daily clean-up."
					>
						<ServerMaintenanceActions serverId={serverId} />
					</Section>
				)}
			</div>
		),
		builds: <BuildsTab serverId={remoteId} />,
		health: (
			<div className="flex flex-col gap-4">
				{monitoringUrl && (
					<ShowMonitoringModal
						url={monitoringUrl}
						token={server?.metricsConfig?.server?.token ?? ""}
					>
						<Button variant="outline" className="w-fit">
							<BarChartHorizontalBigIcon aria-hidden />
							Open monitoring
						</Button>
					</ShowMonitoringModal>
				)}
				<ShowHealth serverId={remoteId} />
			</div>
		),
		setup: <SetupServerPanel serverId={serverId} defaultTab={setupStep} />,
		security: <ServerSecurityPanel serverId={serverId} />,
		"web-server": <LocalWebServerTab />,
		terminal: <ServerTerminalPanel serverId={serverId} />,
	};

	const tabs: ResponsiveTab<ServerTab>[] = available.map((value) => ({
		value,
		label: SERVER_TAB_LABELS[value],
		content: content[value],
	}));

	return (
		<div className="flex min-w-0 flex-col gap-6 pb-10">
			<Link
				to="/dashboard/servers"
				className="-ml-1 flex min-h-10 w-fit items-center gap-1 rounded-md px-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
			>
				<ChevronLeft aria-hidden className="size-4" />
				Servers
			</Link>
			<header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
				<div className="flex min-w-0 gap-3">
					<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40">
						<ServerIcon aria-hidden className="size-5" />
					</div>
					<div className="flex min-w-0 flex-col gap-1.5">
						<div className="flex min-w-0 flex-wrap items-center gap-2">
							<h1
								className="min-w-0 truncate text-xl font-semibold tracking-tight"
								title={name}
							>
								{name}
							</h1>
							<StatusBadge
								status={isActive ? "running" : "stopped"}
								label={isActive ? "Active" : "Inactive"}
							/>
							{isBuildServer && <Badge variant="secondary">Build server</Badge>}
						</div>
						{ip && (
							<span className="font-mono text-xs text-muted-foreground">
								{ip}
							</span>
						)}
					</div>
				</div>
				{!isLocal && server && (
					<div className="flex shrink-0 flex-wrap gap-2">
						{canEditServer && (
							<HandleServers serverId={serverId}>
								<Button variant="outline">
									<Pencil aria-hidden />
									Edit
								</Button>
							</HandleServers>
						)}
						{permissions?.server.delete && !server.isCloudServer && (
							<DeleteServerModal
								serverId={serverId}
								serverName={server.name}
								onDeleted={() => navigate({ to: "/dashboard/servers" })}
							>
								<Button
									variant="ghost"
									className="text-destructive hover:bg-destructive/10 hover:text-destructive"
								>
									<Trash2 aria-hidden />
									Delete
								</Button>
							</DeleteServerModal>
						)}
					</div>
				)}
			</header>
			{!isActive ? (
				<EmptyState
					icon={ServerOff}
					title="This server is inactive"
					description="It was deactivated because of an unpaid invoice. Pay the invoice to use it again; contact support if you think this is a mistake."
					action={
						<Button variant="outline" asChild>
							<Link to="/dashboard/settings/billing">Go to billing</Link>
						</Button>
					}
				/>
			) : (
				<ResponsiveTabs
					tabs={tabs}
					value={active}
					onValueChange={(next) =>
						navigate({
							to: "/dashboard/servers/$serverId",
							params: { serverId },
							search: next === "overview" ? {} : { tab: next },
							replace: true,
						})
					}
				/>
			)}
		</div>
	);
}
