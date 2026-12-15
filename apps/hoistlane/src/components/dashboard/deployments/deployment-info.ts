import { linkOptions } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/server/api/root";
import type { DeploymentLogContext } from "./deployment-log-view";

export type CentralizedDeployment =
	inferRouterOutputs<AppRouter>["deployment"]["allCentralized"][number];

export function getServiceInfo(d: CentralizedDeployment) {
	const app = d.application;
	const comp = d.compose;
	if (app?.environment?.project && app.environment) {
		return {
			type: "Application" as const,
			kind: "application" as const,
			name: app.name,
			icon: app.icon,
			projectId: app.environment.project.projectId,
			environmentId: app.environment.environmentId,
			projectName: app.environment.project.name,
			environmentName: app.environment.name,
			serviceId: app.applicationId,
			link: linkOptions({
				to: "/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId",
				params: {
					projectId: app.environment.project.projectId,
					environmentId: app.environment.environmentId,
					applicationId: app.applicationId,
				},
				search: { tab: "deployments" },
			}),
		};
	}
	if (comp?.environment?.project && comp.environment) {
		return {
			type: "Compose" as const,
			kind: "compose" as const,
			name: comp.name,
			icon: comp.icon,
			projectId: comp.environment.project.projectId,
			environmentId: comp.environment.environmentId,
			projectName: comp.environment.project.name,
			environmentName: comp.environment.name,
			serviceId: comp.composeId,
			link: linkOptions({
				to: "/dashboard/project/$projectId/environment/$environmentId/services/compose/$composeId",
				params: {
					projectId: comp.environment.project.projectId,
					environmentId: comp.environment.environmentId,
					composeId: comp.composeId,
				},
				search: { tab: "deployments" },
			}),
		};
	}
	return null;
}

export function getServerName(d: CentralizedDeployment): string | null {
	return (
		d.server?.name ??
		d.application?.server?.name ??
		d.compose?.server?.name ??
		null
	);
}

export function getLogContext(d: CentralizedDeployment): DeploymentLogContext {
	const info = getServiceInfo(d);
	return {
		logServerId:
			d.buildServerId ??
			d.serverId ??
			d.application?.server?.serverId ??
			d.compose?.server?.serverId ??
			null,
		serverName: getServerName(d) ?? "Hoistlane server",
		serviceName: info ? `${info.projectName} / ${info.name}` : null,
		serviceLink: info?.link,
		service: info ? { type: info.kind, id: info.serviceId } : undefined,
	};
}
