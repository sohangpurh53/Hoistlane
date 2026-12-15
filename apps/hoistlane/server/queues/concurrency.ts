import { db } from "@hoistlane/server/db";
import { applications, server } from "@hoistlane/server/db/schema";
import { getWebServerSettings } from "@hoistlane/server/services/web-server-settings";
import { eq } from "drizzle-orm";
import { getPartition, LOCAL_PARTITION } from "./in-memory-queue";
import type { DeploymentJob } from "./queue-types";

/**
 * Resolve the effective builds concurrency for a queue partition.
 *
 * - `LOCAL_PARTITION` -> concurrency stored on the web server settings (the
 *   local Hoistlane web server).
 * - any other partition -> concurrency stored on the matching `server` row.
 */
export const resolveBuildsConcurrency = async (
	partition: string,
): Promise<number> => {
	try {
		if (partition === LOCAL_PARTITION) {
			const settings = await getWebServerSettings();
			return normalize(settings?.buildsConcurrency ?? 1);
		}

		const currentServer = await db.query.server.findFirst({
			where: eq(server.serverId, partition),
			columns: { buildsConcurrency: true },
		});
		return normalize(currentServer?.buildsConcurrency ?? 1);
	} catch (error) {
		console.error(
			"Failed to resolve builds concurrency, defaulting to 1",
			error,
		);
		return 1;
	}
};

const normalize = (value: number): number => Math.max(1, Math.floor(value));

/**
 * Applications build on their build server when one is set, so the build
 * counts against that server's concurrency rather than the deploy server's.
 */
export const resolveBuildPartition = async (
	data: DeploymentJob,
): Promise<string> => {
	if (data.applicationType === "compose") return getPartition(data);
	try {
		const application = await db.query.applications.findFirst({
			where: eq(applications.applicationId, data.applicationId),
			columns: { buildServerId: true, serverId: true },
		});
		return (
			application?.buildServerId || application?.serverId || getPartition(data)
		);
	} catch (error) {
		console.error("Failed to resolve the build server for a job", error);
		return getPartition(data);
	}
};
