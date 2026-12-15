import { Link } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import {
	ArrowRight,
	Earth,
	FolderKanban,
	Plus,
	Server,
	SquareStack,
	TriangleAlert,
} from "lucide-react";
import { useMemo } from "react";
import { getServiceInfo } from "~/components/dashboard/deployments/deployment-info";
import { ServerCards } from "~/components/dashboard/servers/servers-page";
import { EmptyState } from "~/components/shared/empty-state";
import { StatusBadge } from "~/components/shared/status-badge";
import { Button } from "~/components/ui/button";
import { summarizeAttention } from "~/lib/dashboard-attention";
import { getDeploymentState } from "~/lib/deployment-state";
import { api } from "~/utils/api";

function Section({
	title,
	icon: Icon,
	action,
	children,
}: {
	title: string;
	icon: React.ComponentType<{ className?: string }>;
	action?: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<section className="flex min-w-0 flex-col gap-3">
			<div className="flex items-center justify-between gap-2">
				<h2 className="flex items-center gap-2 text-base font-semibold">
					<Icon className="size-4 text-muted-foreground" />
					{title}
				</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

function SeeAll({ to, label }: { to: string; label: string }) {
	return (
		<Button variant="ghost" size="sm" asChild>
			<Link to={to}>
				{label}
				<ArrowRight aria-hidden />
			</Link>
		</Button>
	);
}

function AttentionStrip({
	failed,
	outOfMemory,
	building,
}: {
	failed: number;
	outOfMemory: number;
	building: number;
}) {
	if (failed === 0 && building === 0) return null;
	const parts: string[] = [];
	if (failed > 0) {
		parts.push(
			`${failed} failed deployment${failed === 1 ? "" : "s"} in the last day${outOfMemory > 0 ? ` (${outOfMemory} out of memory)` : ""}`,
		);
	}
	if (building > 0) {
		parts.push(`${building} build${building === 1 ? "" : "s"} running`);
	}

	return (
		<div
			role="status"
			className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 sm:flex-row sm:items-center sm:justify-between"
		>
			<p className="flex items-start gap-2 text-sm">
				<TriangleAlert
					aria-hidden
					className="mt-0.5 size-4 shrink-0 text-warning"
				/>
				{parts.join(" · ")}
			</p>
			<Button variant="outline" size="sm" className="w-fit" asChild>
				<Link to="/dashboard/deployments">View deployments</Link>
			</Button>
		</div>
	);
}

function countServices(env: Record<string, unknown>): number {
	return [
		"applications",
		"compose",
		"postgres",
		"mysql",
		"mariadb",
		"mongo",
		"redis",
		"libsql",
	].reduce((total, key) => {
		const list = env[key];
		return total + (Array.isArray(list) ? list.length : 0);
	}, 0);
}

function ProjectsList() {
	const { data: projects, isPending } = api.project.all.useQuery();
	const sorted = useMemo(
		() =>
			[...(projects ?? [])]
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				)
				.slice(0, 6),
		[projects],
	);

	if (isPending) {
		return <div className="h-24 animate-pulse rounded-xl bg-muted" />;
	}
	if (sorted.length === 0) {
		return (
			<EmptyState
				icon={FolderKanban}
				title="No projects yet"
				description="A project groups the apps, compose stacks and databases of one product."
				action={
					<Button asChild>
						<Link to="/dashboard/projects">
							<Plus aria-hidden />
							New project
						</Link>
					</Button>
				}
			/>
		);
	}

	return (
		<ul className="divide-y rounded-xl border bg-background">
			{sorted.map((project) => {
				const services = project.environments.reduce(
					(total, env) =>
						total + countServices(env as unknown as Record<string, unknown>),
					0,
				);
				const firstEnv = project.environments[0];
				return (
					<li key={project.projectId}>
						<Link
							to={
								firstEnv
									? "/dashboard/project/$projectId/environment/$environmentId"
									: "/dashboard/projects"
							}
							params={{
								projectId: project.projectId,
								environmentId: firstEnv?.environmentId ?? "",
							}}
							className="flex min-w-0 items-center justify-between gap-3 px-4 py-3 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
						>
							<span className="truncate text-sm font-medium">
								{project.name}
							</span>
							<span className="shrink-0 text-xs text-muted-foreground tabular-nums">
								{services} service{services === 1 ? "" : "s"} ·{" "}
								{project.environments.length} env
								{project.environments.length === 1 ? "" : "s"}
							</span>
						</Link>
					</li>
				);
			})}
		</ul>
	);
}

export function DashboardHeader() {
	const { data: auth } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const firstName = auth?.user?.firstName?.trim();

	return (
		<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
			<div className="flex flex-col gap-1">
				<h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
				<p className="text-sm text-muted-foreground">
					{firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				{permissions?.project.create && (
					<Button asChild>
						<Link to="/dashboard/projects">
							<Plus aria-hidden />
							New project
						</Link>
					</Button>
				)}
				{permissions?.server.create && (
					<Button variant="outline" asChild>
						<Link to="/dashboard/servers">
							<Server aria-hidden />
							Add server
						</Link>
					</Button>
				)}
				<Button variant="outline" asChild>
					<Link to="/dashboard/domains">
						<Earth aria-hidden />
						Domains
					</Link>
				</Button>
			</div>
		</div>
	);
}

export const ShowHome = () => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const canReadDeployments = !!permissions?.deployment.read;
	const { data: deployments } = api.deployment.allCentralized.useQuery(
		undefined,
		{ enabled: canReadDeployments, refetchInterval: 10000 },
	);

	const canSeeServers =
		!!permissions?.server.read ||
		(isCloud === false && !!permissions?.organization.update);
	const canSeeProjects = !!permissions?.service.read;

	const recent = useMemo(
		() =>
			[...(deployments ?? [])]
				.sort(
					(a, b) =>
						new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
				)
				.slice(0, 10),
		[deployments],
	);
	const attention = useMemo(
		() => summarizeAttention(deployments ?? [], Date.now()),
		[deployments],
	);

	return (
		<div className="flex min-w-0 flex-col gap-8 pb-10">
			{canReadDeployments && <AttentionStrip {...attention} />}

			{canSeeServers && (
				<Section
					title="Servers"
					icon={Server}
					action={<SeeAll to="/dashboard/servers" label="All servers" />}
				>
					<ServerCards limit={3} />
				</Section>
			)}

			<div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
				{canReadDeployments && (
					<Section
						title="Recent deployments"
						icon={SquareStack}
						action={<SeeAll to="/dashboard/deployments" label="See all" />}
					>
						{recent.length === 0 ? (
							<EmptyState
								icon={SquareStack}
								title="No deployments yet"
								description="Deploy a service and it shows up here."
							/>
						) : (
							<ul className="divide-y rounded-xl border bg-background">
								{recent.map((deployment) => {
									const info = getServiceInfo(deployment);
									if (!info) return null;
									return (
										<li key={deployment.deploymentId}>
											<Link
												to="/dashboard/deployments/$deploymentId"
												params={{ deploymentId: deployment.deploymentId }}
												className="flex min-w-0 items-center gap-3 px-4 py-3 outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
											>
												<div className="flex min-w-0 flex-1 flex-col">
													<span className="truncate text-sm font-medium">
														{info.name}
													</span>
													<span className="truncate text-xs text-muted-foreground">
														{info.projectName} · {info.environmentName}
													</span>
												</div>
												<StatusBadge status={getDeploymentState(deployment)} />
												<span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:inline">
													{formatDistanceToNow(new Date(deployment.createdAt), {
														addSuffix: true,
													})}
												</span>
											</Link>
										</li>
									);
								})}
							</ul>
						)}
					</Section>
				)}
				{canSeeProjects && (
					<Section
						title="Projects"
						icon={FolderKanban}
						action={<SeeAll to="/dashboard/projects" label="All projects" />}
					>
						<ProjectsList />
					</Section>
				)}
			</div>
		</div>
	);
};
