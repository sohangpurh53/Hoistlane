import { Link, useNavigate } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import { ExternalLink, Globe, MemoryStick, Rocket } from "lucide-react";
import { formatBytes } from "~/components/shared/ram-bar";
import { StatusBadge, type StatusKind } from "~/components/shared/status-badge";
import { Button } from "~/components/ui/button";
import { getDeploymentState } from "~/lib/deployment-state";
import type { ServiceTab, SettingsSection } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export function domainUrl(domain: {
	host: string;
	https: boolean;
	path?: string | null;
}) {
	const path = domain.path && domain.path !== "/" ? domain.path : "";
	return `${domain.https ? "https" : "http"}://${domain.host}${path}`;
}

function OverviewCard({
	title,
	icon: Icon,
	children,
	action,
}: {
	title: string;
	icon: React.ComponentType<{ className?: string }>;
	children: React.ReactNode;
	action?: React.ReactNode;
}) {
	return (
		<section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-background p-4">
			<div className="flex items-center justify-between gap-2">
				<h2 className="flex items-center gap-2 text-sm font-medium">
					<Icon className="size-4 text-muted-foreground" />
					{title}
				</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

function useGoToTab() {
	const navigate = useNavigate();
	return (tab: ServiceTab, section?: SettingsSection) =>
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				tab,
				section,
			}),
		});
}

function LastDeploymentCard({
	id,
	type,
}: {
	id: string;
	type: "application" | "compose";
}) {
	const goToTab = useGoToTab();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: deployments } = api.deployment.allByType.useQuery(
		{ id, type },
		{ enabled: !!permissions?.deployment.read, refetchInterval: 5000 },
	);
	if (!permissions?.deployment.read) return null;
	const last = deployments?.[0];

	return (
		<OverviewCard
			title="Last deployment"
			icon={Rocket}
			action={
				<Button
					variant="ghost"
					size="sm"
					onClick={() => goToTab("deployments")}
				>
					All
				</Button>
			}
		>
			{last ? (
				<div className="flex flex-col gap-2">
					<div className="flex flex-wrap items-center gap-2">
						<StatusBadge status={getDeploymentState(last)} />
						<span className="text-xs text-muted-foreground">
							{formatDistanceToNow(new Date(last.createdAt), {
								addSuffix: true,
							})}
						</span>
					</div>
					{last.title && (
						<p className="line-clamp-2 text-sm text-muted-foreground">
							{last.title}
						</p>
					)}
					<Button variant="outline" size="sm" className="w-fit" asChild>
						<Link
							to="/dashboard/deployments/$deploymentId"
							params={{ deploymentId: last.deploymentId }}
						>
							View log
						</Link>
					</Button>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">Not deployed yet.</p>
			)}
		</OverviewCard>
	);
}

interface Props {
	type: "application" | "compose" | "database";
	id: string;
	status: StatusKind;
	domains?: {
		domainId: string;
		host: string;
		https: boolean;
		path?: string | null;
	}[];
	resources?: { memoryLimit?: string | null; cpuLimit?: string | null };
	children?: React.ReactNode;
}

export function ServiceOverview({
	type,
	id,
	status,
	domains,
	resources,
	children,
}: Props) {
	const goToTab = useGoToTab();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const memoryLimit = Number(resources?.memoryLimit);

	return (
		<div className="flex min-w-0 flex-col gap-4">
			<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
				{type !== "database" && <LastDeploymentCard id={id} type={type} />}
				{domains && permissions?.domain.read && (
					<OverviewCard
						title="Domains"
						icon={Globe}
						action={
							<Button
								variant="ghost"
								size="sm"
								onClick={() => goToTab("domains")}
							>
								Manage
							</Button>
						}
					>
						{domains.length === 0 ? (
							<p className="text-sm text-muted-foreground">No domains yet.</p>
						) : (
							<ul className="flex flex-col gap-1.5">
								{domains.slice(0, 3).map((domain) => (
									<li key={domain.domainId} className="min-w-0">
										<a
											href={domainUrl(domain)}
											target="_blank"
											rel="noopener noreferrer"
											className="flex min-w-0 items-center gap-1 text-sm text-brand-text underline-offset-4 hover:underline"
										>
											<span className="truncate">{domain.host}</span>
											<ExternalLink aria-hidden className="size-3.5 shrink-0" />
										</a>
									</li>
								))}
								{domains.length > 3 && (
									<li className="text-xs text-muted-foreground">
										and {domains.length - 3} more
									</li>
								)}
							</ul>
						)}
					</OverviewCard>
				)}
				{resources && (
					<OverviewCard
						title="Resources"
						icon={MemoryStick}
						action={
							permissions?.service.create ? (
								<Button
									variant="ghost"
									size="sm"
									onClick={() => goToTab("settings", "resources")}
								>
									Change
								</Button>
							) : undefined
						}
					>
						<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
							<dt className="text-muted-foreground">Status</dt>
							<dd>
								<StatusBadge status={status} />
							</dd>
							<dt className="text-muted-foreground">Memory limit</dt>
							<dd>
								{Number.isFinite(memoryLimit) && memoryLimit > 0
									? formatBytes(memoryLimit)
									: "Not set"}
							</dd>
							<dt className="text-muted-foreground">CPU limit</dt>
							<dd>
								{resources.cpuLimit
									? `${Number(resources.cpuLimit) / 1e9} CPU`
									: "Not set"}
							</dd>
						</dl>
					</OverviewCard>
				)}
			</div>
			{children}
		</div>
	);
}
