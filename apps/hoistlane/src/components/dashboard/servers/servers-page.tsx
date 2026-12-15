import { Link } from "@tanstack/react-router";
import {
	ChevronRight,
	Hammer,
	ServerIcon,
	Settings,
	Terminal,
} from "lucide-react";
import { HandleServers } from "~/components/dashboard/settings/servers/handle-servers";
import { WelcomeSubscription } from "~/components/dashboard/settings/servers/welcome-stripe/welcome-subscription";
import { EmptyState } from "~/components/shared/empty-state";
import { StatusBadge } from "~/components/shared/status-badge";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { LOCAL_SERVER_ID } from "~/lib/server-tabs";
import { api } from "~/utils/api";
import { ServerMemory } from "./server-memory";

interface CardProps {
	serverId: string;
	name: string;
	description: string;
	ipAddress?: string | null;
	isActive: boolean;
	isBuildServer?: boolean;
	canReadHealth: boolean;
	showTerminal: boolean;
	showSetup: boolean;
	showBuilds: boolean;
}

function ServerCard({
	serverId,
	name,
	description,
	ipAddress,
	isActive,
	isBuildServer,
	canReadHealth,
	showTerminal,
	showSetup,
	showBuilds,
}: CardProps) {
	const isLocal = serverId === LOCAL_SERVER_ID;

	return (
		<li className="flex min-w-0 flex-col gap-4 rounded-xl border bg-background p-4">
			<div className="flex min-w-0 items-start justify-between gap-3">
				<div className="flex min-w-0 flex-col gap-1">
					<Link
						to="/dashboard/servers/$serverId"
						params={{ serverId }}
						className="flex min-w-0 items-center gap-2 rounded-sm text-base font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
					>
						<ServerIcon aria-hidden className="size-4 shrink-0" />
						<span className="truncate" title={name}>
							{name}
						</span>
					</Link>
					<span className="text-xs text-muted-foreground">{description}</span>
				</div>
				<div className="flex shrink-0 flex-wrap justify-end gap-1.5">
					{isBuildServer && <Badge variant="secondary">Build</Badge>}
					<StatusBadge
						status={isActive ? "running" : "stopped"}
						label={isActive ? "Active" : "Inactive"}
					/>
				</div>
			</div>
			{ipAddress && (
				<span className="font-mono text-xs text-muted-foreground">
					{ipAddress}
				</span>
			)}
			{isActive && (
				<ServerMemory
					serverId={isLocal ? undefined : serverId}
					enabled={canReadHealth}
				/>
			)}
			<div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
				{showSetup && (
					<Button variant="outline" size="sm" asChild>
						<Link
							to="/dashboard/servers/$serverId"
							params={{ serverId }}
							search={{ tab: "setup" }}
						>
							<Settings aria-hidden />
							Setup
						</Link>
					</Button>
				)}
				{showBuilds && (
					<Button variant="outline" size="sm" asChild>
						<Link
							to="/dashboard/servers/$serverId"
							params={{ serverId }}
							search={{ tab: "builds" }}
						>
							<Hammer aria-hidden />
							Builds
						</Link>
					</Button>
				)}
				{showTerminal && (
					<Button variant="outline" size="icon" asChild>
						<Link
							to="/dashboard/servers/$serverId"
							params={{ serverId }}
							search={{ tab: "terminal" }}
							aria-label={`Terminal on ${name}`}
						>
							<Terminal aria-hidden />
						</Link>
					</Button>
				)}
				<Button variant="ghost" size="sm" className="ml-auto" asChild>
					<Link to="/dashboard/servers/$serverId" params={{ serverId }}>
						Open
						<ChevronRight aria-hidden />
					</Link>
				</Button>
			</div>
		</li>
	);
}

/** The Hoistlane server plus remote servers the user can see, as cards. */
export function ServerCards({ limit }: { limit?: number }) {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const showLocal = isCloud === false && !!permissions?.organization.update;
	const { data: webServer } = api.settings.getWebServerSettings.useQuery(
		undefined,
		{ enabled: showLocal },
	);
	const { data: servers } = api.server.all.useQuery(undefined, {
		enabled: !!permissions?.server.read,
	});

	const canReadHealth =
		!!permissions?.docker.read && !!permissions?.server.read;
	const canUseTerminal = !!permissions?.server.terminal;
	const canEditBuilds = isCloud === false && !!permissions?.server.create;
	const remote = limit
		? (servers ?? []).slice(0, Math.max(0, limit - (showLocal ? 1 : 0)))
		: (servers ?? []);

	return (
		<ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
			{showLocal && (
				<ServerCard
					serverId={LOCAL_SERVER_ID}
					name="Hoistlane server"
					description="Runs the panel, Traefik and anything not on a remote server."
					ipAddress={webServer?.serverIp}
					isActive
					canReadHealth={canReadHealth}
					showTerminal={canUseTerminal}
					showSetup={false}
					showBuilds={canEditBuilds}
				/>
			)}
			{remote.map((server) => (
				<ServerCard
					key={server.serverId}
					serverId={server.serverId}
					name={server.name}
					description={`${server.username}@${server.ipAddress}:${server.port}`}
					isActive={server.serverStatus === "active"}
					isBuildServer={server.serverType === "build"}
					canReadHealth={canReadHealth && !!server.sshKeyId}
					showTerminal={canUseTerminal && !!server.sshKeyId}
					showSetup={!!permissions?.server.create}
					showBuilds={canEditBuilds}
				/>
			))}
		</ul>
	);
}

export function ServersPage({ showWelcome }: { showWelcome?: boolean }) {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const canReadRemote = !!permissions?.server.read;
	const { data: servers, isPending } = api.server.all.useQuery(undefined, {
		enabled: canReadRemote,
	});

	return (
		<div className="flex min-w-0 flex-col gap-4">
			{showWelcome && isCloud && <WelcomeSubscription />}
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="flex flex-col gap-1">
					<h1 className="text-2xl font-semibold tracking-tight">Servers</h1>
					<p className="text-sm text-muted-foreground">
						The Hoistlane server and the remote servers you deploy to.
					</p>
				</div>
				{permissions?.server.create && <HandleServers />}
			</div>

			<ServerCards />

			{canReadRemote && !isPending && servers?.length === 0 && (
				<EmptyState
					icon={ServerIcon}
					title="No remote servers yet"
					description="Add a server to deploy apps away from the Hoistlane machine, or to run builds somewhere else."
				/>
			)}
		</div>
	);
}
