import { IS_CLOUD } from "@hoistlane/server/constants";
import { db } from "@hoistlane/server/db";
import { organization } from "@hoistlane/server/db/schema";
import { findServersByOrganizationForVectorAgent } from "@hoistlane/server/services/server";
import {
	getWebServerSettings,
	releaseWebServerAgent,
} from "@hoistlane/server/services/web-server-settings";
import {
	removeVectorAgent,
	withVectorTargetLock,
} from "@hoistlane/server/setup/vector-setup";
import { eq } from "drizzle-orm";

export const getOrganizationOwnerId = async (organizationId: string) => {
	const org = await db.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { ownerId: true },
	});
	return org?.ownerId ?? null;
};

export const removeVectorAgents = async (organizationId: string) => {
	// Even with an empty selection: Remove saves it before stopping the agent, so a failed Remove can leave one running.
	const servers = await findServersByOrganizationForVectorAgent(organizationId);
	await Promise.all(
		servers.map((server) =>
			withVectorTargetLock(server.serverId, () =>
				removeVectorAgent(server.serverId),
			).catch((error) => {
				console.error(
					`[Vector] Failed to remove the agent on server ${server.serverId} before deleting organization ${organizationId}:`,
					error,
				);
			}),
		),
	);

	if (IS_CLOUD) return;
	await withVectorTargetLock(undefined, async () => {
		const settings = await getWebServerSettings();
		if (settings?.vectorAgentOrganizationId !== organizationId) return;
		await removeVectorAgent().catch((error) => {
			console.error(
				`[Vector] Failed to remove the local agent before deleting organization ${organizationId}:`,
				error,
			);
		});
		await releaseWebServerAgent(organizationId);
	});
};

export const deleteOrganization = async (organizationId: string) => {
	await removeVectorAgents(organizationId);
	return await db
		.delete(organization)
		.where(eq(organization.id, organizationId));
};
