import type { RouterOutputs } from "~/utils/api";

export type EnvironmentService = {
	serverId?: string | null;
	serverName?: string | null;
	name: string;
	type:
		| "mariadb"
		| "application"
		| "postgres"
		| "mysql"
		| "mongo"
		| "redis"
		| "compose"
		| "libsql";
	description?: string | null;
	id: string;
	createdAt: string;
	status?: "idle" | "running" | "done" | "error";
	lastDeployDate?: Date | null;
	icon?: string | null;
};

type Environment = RouterOutputs["environment"]["one"];

export const extractServicesFromEnvironment = (
	environment: Environment | undefined,
) => {
	if (!environment) return [];

	const allServices: EnvironmentService[] = [];

	const applications: EnvironmentService[] =
		environment.applications?.map((item) => {
			// Get the most recent deployment date
			let lastDeployDate: Date | null = null;
			const deployments = (item as any).deployments;
			if (deployments && deployments.length > 0) {
				for (const deployment of deployments) {
					const deployDate = new Date(
						deployment.finishedAt ||
							deployment.startedAt ||
							deployment.createdAt,
					);
					if (!lastDeployDate || deployDate > lastDeployDate) {
						lastDeployDate = deployDate;
					}
				}
			}
			return {
				name: item.name,
				type: "application",
				id: item.applicationId,
				createdAt: item.createdAt,
				status: item.applicationStatus,
				description: item.description,
				serverId: item.serverId,
				serverName: item?.server?.name || null,
				lastDeployDate,
				icon: item.icon || null,
			};
		}) || [];

	const mariadb: EnvironmentService[] =
		environment.mariadb?.map((item) => ({
			name: item.name,
			type: "mariadb",
			id: item.mariadbId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const postgres: EnvironmentService[] =
		environment.postgres?.map((item) => ({
			name: item.name,
			type: "postgres",
			id: item.postgresId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const mongo: EnvironmentService[] =
		environment.mongo?.map((item) => ({
			name: item.name,
			type: "mongo",
			id: item.mongoId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const redis: EnvironmentService[] =
		environment.redis?.map((item) => ({
			name: item.name,
			type: "redis",
			id: item.redisId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const mysql: EnvironmentService[] =
		environment.mysql?.map((item) => ({
			name: item.name,
			type: "mysql",
			id: item.mysqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	const compose: EnvironmentService[] =
		environment.compose?.map((item) => {
			// Get the most recent deployment date
			let lastDeployDate: Date | null = null;
			const deployments = (item as any).deployments;
			if (deployments && deployments.length > 0) {
				for (const deployment of deployments) {
					const deployDate = new Date(
						deployment.finishedAt ||
							deployment.startedAt ||
							deployment.createdAt,
					);
					if (!lastDeployDate || deployDate > lastDeployDate) {
						lastDeployDate = deployDate;
					}
				}
			}
			return {
				name: item.name,
				type: "compose",
				id: item.composeId,
				createdAt: item.createdAt,
				status: item.composeStatus,
				description: item.description,
				serverId: item.serverId,
				serverName: item?.server?.name || null,
				lastDeployDate,
				icon: item.icon || null,
			};
		}) || [];

	const libsql: EnvironmentService[] =
		environment.libsql?.map((item) => ({
			name: item.name,
			type: "libsql",
			id: item.libsqlId,
			createdAt: item.createdAt,
			status: item.applicationStatus,
			description: item.description,
			serverId: item.serverId,
			serverName: item?.server?.name || null,
		})) || [];

	allServices.push(
		...applications,
		...compose,
		...libsql,
		...mysql,
		...redis,
		...mongo,
		...postgres,
		...mariadb,
	);

	allServices.sort((a, b) => {
		return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
	});

	return allServices;
};

export const SORT_OPTIONS = [
	{ value: "lastDeploy-desc", label: "Recently deployed" },
	{ value: "createdAt-desc", label: "Newest first" },
	{ value: "createdAt-asc", label: "Oldest first" },
	{ value: "name-asc", label: "Name (A-Z)" },
	{ value: "name-desc", label: "Name (Z-A)" },
	{ value: "type-asc", label: "Type (A-Z)" },
	{ value: "type-desc", label: "Type (Z-A)" },
] as const;

/** Services that were never deployed always sort after deployed ones, in both directions. */
export function sortServices(
	services: readonly EnvironmentService[],
	sortBy: string,
): EnvironmentService[] {
	const [field, direction] = sortBy.split("-");
	return [...services].sort((a, b) => {
		if (field === "lastDeploy") {
			const aDate = a.lastDeployDate;
			const bDate = b.lastDeployDate;
			if (!aDate && !bDate) return 0;
			if (!aDate) return 1;
			if (!bDate) return -1;
			return direction === "desc"
				? bDate.getTime() - aDate.getTime()
				: aDate.getTime() - bDate.getTime();
		}
		let comparison = 0;
		if (field === "name") comparison = a.name.localeCompare(b.name);
		else if (field === "type") comparison = a.type.localeCompare(b.type);
		else if (field === "createdAt") {
			comparison =
				new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
		}
		return direction === "asc" ? comparison : -comparison;
	});
}

export const LOCAL_SERVER_FILTER = "hoistlane-server";

export interface ServiceFilters {
	query: string;
	types: readonly string[];
	/** "all", LOCAL_SERVER_FILTER, or a server id. */
	serverId: string;
}

export function filterServices(
	services: readonly EnvironmentService[],
	{ query, types, serverId }: ServiceFilters,
): EnvironmentService[] {
	const needle = query.trim().toLowerCase();
	return services.filter(
		(service) =>
			(!needle ||
				service.name.toLowerCase().includes(needle) ||
				service.description?.toLowerCase().includes(needle)) &&
			(types.length === 0 || types.includes(service.type)) &&
			(serverId === "" ||
				serverId === "all" ||
				(serverId === LOCAL_SERVER_FILTER && !service.serverId) ||
				service.serverId === serverId),
	);
}
