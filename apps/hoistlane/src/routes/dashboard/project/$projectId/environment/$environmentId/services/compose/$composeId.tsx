import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ShowImport } from "~/components/dashboard/application/advanced/import/show-import";
import { ShowVolumes } from "~/components/dashboard/application/advanced/volumes/show-volumes";
import { ShowDeployments } from "~/components/dashboard/application/deployments/show-deployments";
import { ShowDomains } from "~/components/dashboard/application/domains/show-domains";
import { ShowEnvironment } from "~/components/dashboard/application/environment/show-environment";
import { ShowIconSettings } from "~/components/dashboard/application/icon/show-icon-settings";
import { ShowPatches } from "~/components/dashboard/application/patches/show-patches";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { ShowVolumeBackups } from "~/components/dashboard/application/volume-backups/show-volume-backups";
import { AddCommandCompose } from "~/components/dashboard/compose/advanced/add-command";
import { IsolatedDeploymentTab } from "~/components/dashboard/compose/advanced/add-isolation";
import { FreshVolumes } from "~/components/dashboard/compose/advanced/fresh-volumes";
import { ShowComposeContainers } from "~/components/dashboard/compose/containers/show-compose-containers";
import { DeleteService } from "~/components/dashboard/compose/delete-service";
import { ShowGeneralCompose } from "~/components/dashboard/compose/general/show";
import { ShowDockerLogsCompose } from "~/components/dashboard/compose/logs/show";
import { ShowDockerLogsStack } from "~/components/dashboard/compose/logs/show-stack";
import { UpdateCompose } from "~/components/dashboard/compose/update-compose";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import { ComposeFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-compose-monitoring";
import { ComposePaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-compose-monitoring";
import { AssignComposeNetworks } from "~/components/dashboard/networks/assign-compose-networks";
import { ComposeHeaderActions } from "~/components/dashboard/service/service-actions";
import {
	domainUrl,
	ServiceOverview,
} from "~/components/dashboard/service/service-overview";
import {
	DangerZone,
	DangerZoneItem,
	ServiceHeader,
	ServicePage,
	SettingsSections,
	useOpenSettingsSection,
} from "~/components/dashboard/service/service-page";
import { TransferService } from "~/components/dashboard/shared/transfer-service";
import { toStatusKind } from "~/components/shared/status-badge";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import { pageTitle } from "~/lib/head";
import { serviceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/services/compose/$composeId",
)({
	validateSearch: serviceSearch("compose"),
	loader: async ({ context, params }) => {
		const compose = await context.trpc.compose.one
			.fetch({ composeId: params.composeId })
			.catch(() => null);
		if (!compose) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: compose.name,
			projectName: compose.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Compose: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Service,
});

function Service() {
	const { composeId } = Route.useParams();
	const { tab = "overview", section } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const openSection = useOpenSettingsSection();

	const { data } = api.compose.one.useQuery({ composeId });
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;
	const showMonitoring =
		!!permissions?.monitoring.read &&
		((!!data?.serverId && !!isCloud) || !data?.server);
	const status = toStatusKind(data?.composeStatus, "service");
	const firstDomain = data?.domains?.[0];
	const appType = data?.composeType || "docker-compose";

	return (
		<>
			<UseKeyboardNav forPage="compose" />
			<ServicePage
				tab={tab}
				inactiveServerName={
					data?.server?.serverStatus === "inactive" ? data.server.name : null
				}
				header={
					<ServiceHeader
						icon={
							<ShowIconSettings
								serviceId={composeId}
								serviceType="compose"
								icon={data?.icon}
							/>
						}
						name={data?.name}
						description={data?.description}
						appName={data?.appName}
						status={status}
						server={{
							name: data?.server?.name,
							ipAddress: data?.server?.ipAddress,
							isInactive: data?.server?.serverStatus === "inactive",
						}}
						domainUrl={firstDomain ? domainUrl(firstDomain) : undefined}
						editButton={canEdit && <UpdateCompose composeId={composeId} />}
						actions={
							<ComposeHeaderActions
								id={composeId}
								onOpenDangerZone={
									canEdit || canDelete ? () => openSection("danger") : undefined
								}
								onDeployed={() => navigate({ search: { tab: "deployments" } })}
							/>
						}
					/>
				}
				tabs={[
					{
						value: "overview",
						content: (
							<ServiceOverview
								type="compose"
								id={composeId}
								status={status}
								domains={data?.domains}
							>
								{permissions?.service.read && (
									<ShowComposeContainers
										serverId={data?.serverId || undefined}
										appName={data?.appName || ""}
										appType={appType}
										serviceId={data?.composeId}
									/>
								)}
							</ServiceOverview>
						),
					},
					{
						value: "source",
						content: (
							<div className="flex flex-col gap-4">
								<ShowGeneralCompose composeId={composeId} />
								{canEdit && <AddCommandCompose composeId={composeId} />}
								{canEdit && <ShowImport composeId={composeId} />}
								{data?.sourceType !== "raw" && (
									<ShowPatches id={composeId} type="compose" />
								)}
							</div>
						),
					},
					{
						value: "environment",
						hidden: !permissions?.envVars.read,
						content: <ShowEnvironment id={composeId} type="compose" />,
					},
					{
						value: "domains",
						hidden: !permissions?.domain.read,
						content: <ShowDomains id={composeId} type="compose" />,
					},
					{
						value: "deployments",
						hidden: !permissions?.deployment.read,
						content: (
							<ShowDeployments
								id={composeId}
								type="compose"
								serverId={data?.serverId || ""}
								refreshToken={data?.refreshToken || ""}
							/>
						),
					},
					{
						value: "logs",
						hidden: !permissions?.logs.read && !showMonitoring,
						content: (
							<div className="flex flex-col gap-4">
								{permissions?.logs.read &&
									(appType === "docker-compose" ? (
										<ShowDockerLogsCompose
											serverId={data?.serverId || ""}
											appName={data?.appName || ""}
											appType={appType}
											serviceId={data?.composeId}
										/>
									) : (
										<ShowDockerLogsStack
											serverId={data?.serverId || ""}
											appName={data?.appName || ""}
											serviceId={data?.composeId}
										/>
									))}
								{showMonitoring && (
									<div className="flex flex-col rounded-lg border">
										{data?.serverId && isCloud ? (
											<ComposePaidMonitoring
												serverId={data?.serverId || ""}
												baseUrl={`http://${data?.server?.ipAddress}:${data?.server?.metricsConfig?.server?.port}`}
												appName={data?.appName || ""}
												token={data?.server?.metricsConfig?.server?.token || ""}
												appType={appType}
											/>
										) : (
											<ComposeFreeMonitoring
												serverId={data?.serverId || ""}
												appName={data?.appName || ""}
												appType={appType}
												serviceId={data?.composeId}
											/>
										)}
									</div>
								)}
							</div>
						),
					},
					{
						value: "settings",
						hidden:
							!canEdit &&
							!canDelete &&
							!permissions?.schedule.read &&
							!permissions?.volumeBackup.read,
						content: (
							<SettingsSections
								focus={section}
								sections={[
									{
										id: "storage",
										title: "Storage",
										description:
											"Volumes, mounts, database backups and volume backups.",
										hidden: !canEdit && !permissions?.volumeBackup.read,
										content: (
											<>
												{canEdit && (
													<ShowVolumes id={composeId} type="compose" />
												)}
												{canEdit && (
													<ShowBackups id={composeId} backupType="compose" />
												)}
												{permissions?.volumeBackup.read && (
													<ShowVolumeBackups
														id={composeId}
														type="compose"
														serverId={data?.serverId || ""}
													/>
												)}
											</>
										),
									},
									{
										id: "network",
										title: "Network",
										description: "Docker networks and isolated deployments.",
										hidden: !canEdit,
										content: (
											<>
												<AssignComposeNetworks composeId={composeId} />
												<IsolatedDeploymentTab composeId={composeId} />
											</>
										),
									},
									{
										id: "schedules",
										title: "Schedules",
										description: "Commands that run on a timetable.",
										hidden: !permissions?.schedule.read,
										content: (
											<ShowSchedules id={composeId} scheduleType="compose" />
										),
									},
									{
										id: "danger",
										title: "Danger zone",
										tone: "danger",
										hidden: !canEdit && !canDelete,
										content: (
											<>
												<FreshVolumes composeId={composeId} />
												<DangerZone>
													{canEdit && (
														<DangerZoneItem
															title="Transfer to another server"
															description="Moves the compose with its volumes and config, then deploys it there."
															action={
																<TransferService
																	id={composeId}
																	type="compose"
																	serverId={data?.serverId}
																	label="Transfer"
																/>
															}
														/>
													)}
													{canDelete && (
														<DangerZoneItem
															title="Delete compose"
															description="Removes the compose and its containers. This can't be undone."
															action={
																<DeleteService
																	id={composeId}
																	type="compose"
																	label="Delete"
																/>
															}
														/>
													)}
												</DangerZone>
											</>
										),
									},
								]}
							/>
						),
					},
				]}
			/>
		</>
	);
}
