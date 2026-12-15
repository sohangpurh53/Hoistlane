import { db } from "@hoistlane/server/db";
import {
	applications,
	compose,
	libsql,
	mariadb,
	mongo,
	mysql,
	postgres,
	redis,
	server,
} from "@hoistlane/server/db/schema";
import {
	execAsync,
	execAsyncRemote,
} from "@hoistlane/server/utils/process/execAsync";
import { eq, isNull } from "drizzle-orm";
import { IS_CLOUD } from "../constants";
import { getWebServerSettings } from "./web-server-settings";

export const DEFAULT_APP_MEMORY_LIMIT_MB = 512;
export const DEFAULT_MEMORY_RESERVE_MB = 1536;

const MB = 1024 * 1024;

export const READ_MEM_TOTAL_COMMAND =
	"awk '/MemTotal/ {print $2}' /proc/meminfo";

export type ResourceLimitSettings = {
	defaultAppMemoryLimitMb: number;
	memoryReserveMb: number;
};

export const getResourceLimitSettings = async (
	serverId?: string | null,
): Promise<ResourceLimitSettings> => {
	const fallback = {
		defaultAppMemoryLimitMb: DEFAULT_APP_MEMORY_LIMIT_MB,
		memoryReserveMb: DEFAULT_MEMORY_RESERVE_MB,
	};
	const settings = serverId
		? await db.query.server.findFirst({
				where: eq(server.serverId, serverId),
				columns: { defaultAppMemoryLimitMb: true, memoryReserveMb: true },
			})
		: await getWebServerSettings();
	return {
		defaultAppMemoryLimitMb:
			settings?.defaultAppMemoryLimitMb ?? fallback.defaultAppMemoryLimitMb,
		memoryReserveMb: settings?.memoryReserveMb ?? fallback.memoryReserveMb,
	};
};

/**
 * Fills in the server's default memory limit (bytes, as the column stores it)
 * when a new service is created without one. A `null` limit is kept: it comes
 * from a duplicated service whose source deliberately has no limit.
 */
export const withDefaultMemoryLimit = async <
	T extends { serverId?: string | null },
>(
	input: T,
): Promise<T & { memoryLimit?: string | null }> => {
	const current = (input as { memoryLimit?: string | null }).memoryLimit;
	if (current !== undefined && current !== "") return input;
	// Cloud has no local Hoistlane server to take the setting from.
	if (IS_CLOUD && !input.serverId) return input;

	try {
		const { defaultAppMemoryLimitMb } = await getResourceLimitSettings(
			input.serverId,
		);
		if (defaultAppMemoryLimitMb <= 0) return input;
		return { ...input, memoryLimit: String(defaultAppMemoryLimitMb * MB) };
	} catch (error) {
		console.error("Failed to read the default app memory limit", error);
		return input;
	}
};

export type MemoryLimitTotals = {
	totalMemoryBytes: number | null;
	sumLimitsBytes: number;
	reserveBytes: number;
	/** RAM the limits may add up to: total RAM minus the reserve. */
	allowedBytes: number | null;
	overBy: number;
	limitedCount: number;
	/** Apps and databases without a limit, plus every compose app (not counted). */
	unlimitedCount: number;
};

const toLimitBytes = (value: string | null | undefined) => {
	if (!value) return 0;
	const bytes = Number.parseInt(value, 10);
	return Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
};

export const calculateMemoryLimitTotals = ({
	totalMemoryBytes,
	memoryLimits,
	composeCount,
	memoryReserveMb,
}: {
	totalMemoryBytes: number | null;
	memoryLimits: (string | null | undefined)[];
	composeCount: number;
	memoryReserveMb: number;
}): MemoryLimitTotals => {
	let sumLimitsBytes = 0;
	let limitedCount = 0;
	for (const limit of memoryLimits) {
		const bytes = toLimitBytes(limit);
		if (bytes > 0) {
			sumLimitsBytes += bytes;
			limitedCount++;
		}
	}
	const reserveBytes = Math.max(0, memoryReserveMb) * MB;
	const allowedBytes =
		totalMemoryBytes === null
			? null
			: Math.max(0, totalMemoryBytes - reserveBytes);
	return {
		totalMemoryBytes,
		sumLimitsBytes,
		reserveBytes,
		allowedBytes,
		overBy:
			allowedBytes === null ? 0 : Math.max(0, sumLimitsBytes - allowedBytes),
		limitedCount,
		unlimitedCount: memoryLimits.length - limitedCount + composeCount,
	};
};

export const parseMemTotalBytes = (stdout: string): number | null => {
	const value = stdout.trim();
	if (!/^\d+$/.test(value)) return null;
	return Number.parseInt(value, 10) * 1024;
};

export const readMemTotalBytes = async (
	serverId?: string | null,
): Promise<number | null> => {
	try {
		const { stdout } = serverId
			? await execAsyncRemote(serverId, READ_MEM_TOTAL_COMMAND)
			: await execAsync(READ_MEM_TOTAL_COMMAND);
		return parseMemTotalBytes(stdout);
	} catch {
		return null;
	}
};

const getServiceMemoryLimits = async (serverId?: string | null) => {
	const tables = [
		applications,
		postgres,
		mysql,
		mariadb,
		mongo,
		redis,
		libsql,
	] as const;
	// Counted across organizations: they all share the same physical RAM.
	const rows = await Promise.all(
		tables.map((table) =>
			db
				.select({ memoryLimit: table.memoryLimit })
				.from(table)
				.where(
					serverId ? eq(table.serverId, serverId) : isNull(table.serverId),
				),
		),
	);
	return rows.flat().map((row) => row.memoryLimit);
};

const countComposeServices = async (serverId?: string | null) => {
	const rows = await db
		.select({ composeId: compose.composeId })
		.from(compose)
		.where(
			serverId ? eq(compose.serverId, serverId) : isNull(compose.serverId),
		);
	return rows.length;
};

export const getMemoryLimitTotals = async (
	serverId?: string | null,
): Promise<MemoryLimitTotals> => {
	const [totalMemoryBytes, memoryLimits, composeCount, settings] =
		await Promise.all([
			readMemTotalBytes(serverId),
			getServiceMemoryLimits(serverId),
			countComposeServices(serverId),
			getResourceLimitSettings(serverId),
		]);
	return calculateMemoryLimitTotals({
		totalMemoryBytes,
		memoryLimits,
		composeCount,
		memoryReserveMb: settings.memoryReserveMb,
	});
};
