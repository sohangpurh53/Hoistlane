import { ShowEnvironment } from "~/components/dashboard/application/environment/show-environment";
import { ShowDockerLogs } from "~/components/dashboard/application/logs/show";
import { DeleteService } from "~/components/dashboard/compose/delete-service";
import { ShowBackups } from "~/components/dashboard/database/backups/show-backups";
import { ContainerFreeMonitoring } from "~/components/dashboard/monitoring/free/container/show-free-container-monitoring";
import { ContainerPaidMonitoring } from "~/components/dashboard/monitoring/paid/container/show-paid-container-monitoring";
import {
	DatabaseHeaderActions,
	type DatabaseKind,
} from "~/components/dashboard/service/service-actions";
import { ServiceOverview } from "~/components/dashboard/service/service-overview";
import {
	DangerZone,
	DangerZoneItem,
	ServiceHeader,
	ServicePage,
	SettingsSections,
	useOpenSettingsSection,
} from "~/components/dashboard/service/service-page";
import { ShowDatabaseAdvancedSettings } from "~/components/dashboard/shared/show-database-advanced-settings";
import { TransferService } from "~/components/dashboard/shared/transfer-service";
import { toStatusKind } from "~/components/shared/status-badge";
import { UseKeyboardNav } from "~/hooks/use-keyboard-nav";
import type { ServiceSearch } from "~/lib/service-tabs";
import { api } from "~/utils/api";

export interface DatabaseData {
	name: string;
	description?: string | null;
	appName: string;
	applicationStatus: string;
	serverId?: string | null;
	memoryLimit?: string | null;
	cpuLimit?: string | null;
	server?: {
		name: string;
		ipAddress: string;
		serverStatus: string;
		metricsConfig?: { server?: { port?: number; token?: string } } | null;
	} | null;
}

const DATABASE_NAMES: Record<DatabaseKind, string> = {
	postgres: "PostgreSQL",
	mysql: "MySQL",
	mariadb: "MariaDB",
	mongo: "MongoDB",
	redis: "Redis",
	libsql: "libSQL",
};

interface Props {
	kind: DatabaseKind;
	id: string;
	data?: DatabaseData;
	search: ServiceSearch;
	icon: React.ReactNode;
	/** Internal and external connection details. */
	credentials: React.ReactNode;
	editButton: React.ReactNode;
}

export function DatabaseServicePage({
	kind,
	id,
	data,
	search,
	icon,
	credentials,
	editButton,
}: Props) {
	const openSection = useOpenSettingsSection();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();

	const canEdit = !!permissions?.service.create;
	const canDelete = !!permissions?.service.delete;
	const showMonitoring =
		!!permissions?.monitoring.read &&
		((!!data?.serverId && !!isCloud) || !data?.server);
	const status = toStatusKind(data?.applicationStatus, "service");
	const noun = DATABASE_NAMES[kind];

	return (
		<>
			<UseKeyboardNav forPage={kind} />
			<ServicePage
				tab={search.tab ?? "overview"}
				inactiveServerName={
					data?.server?.serverStatus === "inactive" ? data.server.name : null
				}
				header={
					<ServiceHeader
						icon={icon}
						name={data?.name}
						description={data?.description}
						appName={data?.appName}
						status={status}
						server={{
							name: data?.server?.name,
							ipAddress: data?.server?.ipAddress,
							isInactive: data?.server?.serverStatus === "inactive",
						}}
						editButton={canEdit && editButton}
						actions={
							<DatabaseHeaderActions
								kind={kind}
								id={id}
								onOpenDangerZone={
									canEdit || canDelete ? () => openSection("danger") : undefined
								}
							/>
						}
					/>
				}
				tabs={[
					{
						value: "overview",
						content: (
							<ServiceOverview
								type="database"
								id={id}
								status={status}
								resources={{
									memoryLimit: data?.memoryLimit,
									cpuLimit: data?.cpuLimit,
								}}
							>
								<div className="flex flex-col gap-4">{credentials}</div>
							</ServiceOverview>
						),
					},
					{
						value: "environment",
						hidden: !permissions?.envVars.read,
						content: <ShowEnvironment id={id} type={kind} />,
					},
					{
						value: "backups",
						hidden: kind === "redis",
						content: kind !== "redis" && (
							<ShowBackups id={id} databaseType={kind} backupType="database" />
						),
					},
					{
						value: "logs",
						hidden: !permissions?.logs.read && !showMonitoring,
						content: (
							<div className="flex flex-col gap-4">
								{permissions?.logs.read && (
									<ShowDockerLogs
										serverId={data?.serverId || ""}
										appName={data?.appName || ""}
										serviceId={id}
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
												serviceId={id}
											/>
										)}
									</div>
								)}
							</div>
						),
					},
					{
						value: "settings",
						hidden: !canEdit && !canDelete,
						content: (
							<SettingsSections
								focus={search.section}
								sections={[
									{
										id: "advanced",
										title: "Advanced",
										description:
											"Custom command, resources, volumes and Docker image.",
										hidden: !canEdit,
										content: (
											<ShowDatabaseAdvancedSettings id={id} type={kind} />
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
														description="Moves the database with its volumes and config, then deploys it there."
														action={
															<TransferService
																id={id}
																type={kind}
																serverId={data?.serverId}
																label="Transfer"
															/>
														}
													/>
												)}
												{canDelete && (
													<DangerZoneItem
														title={`Delete ${noun} database`}
														description="Removes the database, its container and its data. This can't be undone."
														action={
															<DeleteService
																id={id}
																type={kind}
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
