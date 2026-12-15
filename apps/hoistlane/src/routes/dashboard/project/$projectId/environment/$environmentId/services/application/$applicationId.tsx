import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ShowClusterSettings } from "~/components/dashboard/application/advanced/cluster/show-cluster-settings";
import { ShowHighAvailability } from "~/components/dashboard/application/advanced/cluster/show-high-availability";
import { ShowZeroDowntime } from "~/components/dashboard/application/advanced/cluster/show-zero-downtime";
import { AddCommand } from "~/components/dashboard/application/advanced/general/add-command";
import { ShowPorts } from "~/components/dashboard/application/advanced/ports/show-port";
import { ShowRedirects } from "~/components/dashboard/application/advanced/redirects/show-redirects";
import { ShowSecurity } from "~/components/dashboard/application/advanced/security/show-security";
import { ShowBuildServer } from "~/components/dashboard/application/advanced/show-build-server";
import { ShowIdleSleep } from "~/components/dashboard/application/advanced/show-idle-sleep";
import { ShowPauseDuringBuilds } from "~/components/dashboard/application/advanced/show-pause-during-builds";
import { ShowResources } from "~/components/dashboard/application/advanced/show-resources";
import { ShowTraefikConfig } from "~/components/dashboard/application/advanced/traefik/show-traefik-config";
import { ShowVolumes } from "~/components/dashboard/application/advanced/volumes/show-volumes";
import { ShowDeployments } from "~/components/dashboard/application/deployments/show-deployments";
import { ShowDomains } from "~/components/dashboard/application/domains/show-domains";
import { ShowEnvironment } from "~/components/dashboard/application/environment/show";
import { ShowGeneralApplication } from "~/components/dashboard/application/general/show";
import { ShowIconSettings } from "~/components/dashboard/application/icon/show-icon-settings";
import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";
import { ShowPatches } from "~/components/dashboard/application/patches/show-patches";
import { ShowPreviewDeployments } from "~/components/dashboard/application/preview-deployments/show-preview-deployments";
import { ShowSchedules } from "~/components/dashboard/application/schedules/show-schedules";
import { UpdateApplication } from "~/components/dashboard/application/update-application";
import { ShowVolumeBackups } from "~/components/dashboard/application/volume-backups/show-volume-backups";
import { DeleteService } from "~/components/dashboard/compose/delete-service";
import { ContainerFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-container-monitoring";
import { ContainerPaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-container-monitoring";
import { AssignNetworks } from "~/components/dashboard/networks/assign-networks";
import { ApplicationHeaderActions } from "~/components/dashboard/service/service-actions";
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
	"/dashboard/project/$projectId/environment/$environmentId/services/application/$applicationId",
)({
	validateSearch: serviceSearch("application"),
	loader: async ({ context, params }) => {
		const application = await context.trpc.application.one
			.fetch({ applicationId: params.applicationId })
			.catch(() => null);
		if (!application) {
			throw redirect({ to: "/dashboard/home" });
		}
		await context.trpc.settings.isCloud.prefetch();
		return {
			name: application.name,
			projectName: application.environment?.project?.name,
		};
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Application: ${loaderData?.name} - ${loaderData?.projectName}`,
		),
	component: Service,
});

function Service() {
	const { applicationId } = Route.useParams();
	const { tab = "overview", section } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const openSection = useOpenSettingsSection();

	const { data } = api.application.one.useQuery(
		{ applicationId },
		{ refetchInterval: 5000 },
	);
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;
	const showMonitoring =
		!!permissions?.monitoring.read &&
		((!!data?.serverId && !!isCloud) || !data?.server);
	const status = toStatusKind(data?.applicationStatus, "service");
	const firstDomain = data?.domains?.[0];

	return (
		<>
			<UseKeyboardNav forPage="application" />
			<ServicePage
				tab={tab}
				inactiveServerName={
					data?.server?.serverStatus === "inactive" ? data.server.name : null
				}
				header={
					<ServiceHeader
						icon={
							<ShowIconSettings
								serviceId={applicationId}
								serviceType="application"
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
						editButton={
							canEdit && <UpdateApplication applicationId={applicationId} />
						}
						actions={
							<ApplicationHeaderActions
								id={applicationId}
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
								type="application"
								id={applicationId}
								status={status}
								domains={data?.domains}
								resources={{
									memoryLimit: data?.memoryLimit,
									cpuLimit: data?.cpuLimit,
								}}
							/>
						),
					},
					{
						value: "source",
						content: (
							<div className="flex flex-col gap-4">
								<ShowGeneralApplication applicationId={applicationId} />
								{canEdit && <AddCommand applicationId={applicationId} />}
								{canEdit && <ShowBuildServer applicationId={applicationId} />}
								{data?.sourceType !== "docker" && (
									<ShowPatches id={applicationId} type="application" />
								)}
							</div>
						),
					},
					{
						value: "environment",
						hidden: !permissions?.envVars.read,
						content: <ShowEnvironment applicationId={applicationId} />,
					},
					{
						value: "domains",
						hidden: !permissions?.domain.read,
						content: (
							<div className="flex flex-col gap-4">
								<ShowDomains id={applicationId} type="application" />
								{canEdit && <ShowRedirects applicationId={applicationId} />}
								{canEdit && <ShowSecurity applicationId={applicationId} />}
							</div>
						),
					},
					{
						value: "deployments",
						hidden: !permissions?.deployment.read,
						content: (
							<div className="flex flex-col gap-4">
								<ShowDeployments
									id={applicationId}
									type="application"
									serverId={data?.serverId || ""}
									refreshToken={data?.refreshToken || ""}
								/>
								<ShowPreviewDeployments applicationId={applicationId} />
							</div>
						),
					},
					{
						value: "logs",
						hidden: !permissions?.logs.read && !showMonitoring,
						content: (
							<div className="flex flex-col gap-4">
								{permissions?.logs.read && (
									<ShowDockerLogs
										appName={data?.appName || ""}
										serverId={data?.serverId || ""}
										serviceId={data?.applicationId}
									/>
								)}
								{showMonitoring && (
									<div className="flex flex-col gap-4 rounded-lg border p-4 sm:p-6">
										{data?.serverId && isCloud ? (
											<ContainerPaidMonitoring
												appName={data?.appName || ""}
												baseUrl={`http://${data?.server?.ipAddress}:${data?.server?.metricsConfig?.server?.port}`}
												token={data?.server?.metricsConfig?.server?.token || ""}
											/>
										) : (
											<ContainerFreeMonitoring
												appName={data?.appName || ""}
												serviceId={data?.applicationId}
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
										id: "resources",
										title: "Resources",
										description:
											"Memory and CPU limits, and saving RAM during builds or while idle.",
										hidden: !canEdit,
										content: (
											<>
												<ShowResources id={applicationId} type="application" />
												<ShowPauseDuringBuilds applicationId={applicationId} />
												<ShowIdleSleep applicationId={applicationId} />
											</>
										),
									},
									{
										id: "scaling",
										title: "Scaling",
										description:
											"Replicas, health checks and cluster placement.",
										hidden: !canEdit,
										content: (
											<>
												<ShowHighAvailability applicationId={applicationId} />
												<ShowZeroDowntime applicationId={applicationId} />
												<ShowClusterSettings
													id={applicationId}
													type="application"
												/>
											</>
										),
									},
									{
										id: "storage",
										title: "Storage",
										description: "Volumes, mounts and volume backups.",
										hidden: !canEdit && !permissions?.volumeBackup.read,
										content: (
											<>
												{canEdit && (
													<ShowVolumes id={applicationId} type="application" />
												)}
												{permissions?.volumeBackup.read && (
													<ShowVolumeBackups
														id={applicationId}
														type="application"
														serverId={data?.serverId || ""}
													/>
												)}
											</>
										),
									},
									{
										id: "network",
										title: "Network",
										description: "Published ports and Docker networks.",
										hidden: !canEdit,
										content: (
											<>
												<ShowPorts applicationId={applicationId} />
												<AssignNetworks id={applicationId} type="application" />
											</>
										),
									},
									{
										id: "schedules",
										title: "Schedules",
										description: "Commands that run on a timetable.",
										hidden: !permissions?.schedule.read,
										content: (
											<ShowSchedules
												id={applicationId}
												scheduleType="application"
											/>
										),
									},
									{
										id: "traefik",
										title: "Traefik",
										description: "The raw router config for this application.",
										hidden: !canEdit,
										content: (
											<ShowTraefikConfig applicationId={applicationId} />
										),
									},
									{
										id: "danger",
										title: "Danger zone",
										tone: "danger",
										hidden: !canEdit && !canDelete,
										content: (
											<DangerZone>
												{canEdit && (
													<DangerZoneItem
														title="Transfer to another server"
														description="Moves the application with its volumes and config, then deploys it there."
														action={
															<TransferService
																id={applicationId}
																type="application"
																serverId={data?.serverId}
																label="Transfer"
															/>
														}
													/>
												)}
												{canDelete && (
													<DangerZoneItem
														title="Delete application"
														description="Removes the application and its containers. This can't be undone."
														action={
															<DeleteService
																id={applicationId}
																type="application"
																label="Delete"
															/>
														}
													/>
												)}
											</DangerZone>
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
