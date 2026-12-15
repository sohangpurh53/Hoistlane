import { docker } from "@hoistlane/server/constants";
import { db } from "@hoistlane/server/db";
import { applications } from "@hoistlane/server/db/schema";
import { manageDomain } from "@hoistlane/server/utils/traefik/domain";
import {
	isIdleSleepActive,
	SABLIER_CONTAINER,
	SABLIER_IMAGE,
	sablierServiceLabels,
	withSablierPlugin,
} from "@hoistlane/server/utils/traefik/idle-sleep";
import type { MainTraefikConfig } from "@hoistlane/server/utils/traefik/types";
import {
	readMainConfig,
	writeMainConfig,
} from "@hoistlane/server/utils/traefik/web-server";
import { TRPCError } from "@trpc/server";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { quote } from "shell-quote";
import { parse, stringify } from "yaml";
import { execAsync } from "../utils/process/execAsync";
import { findApplicationById } from "./application";
import { findPreviewDeploymentsByApplicationId } from "./preview-deployment";
import {
	readEnvironmentVariableList,
	readPorts,
	writeTraefikSetup,
} from "./settings";
import {
	getWebServerSettings,
	updateWebServerSettings,
} from "./web-server-settings";

export const getIdleSleepStatus = async () => {
	const settings = await getWebServerSettings();
	const sablier = await docker
		.getContainer(SABLIER_CONTAINER)
		.inspect()
		.catch(() => null);
	return {
		enabled: !!settings?.idleSleepEnabled,
		sablierRunning: !!sablier?.State.Running,
	};
};

const pullImage = async (image: string) => {
	const stream = await docker.pull(image);
	await new Promise<void>((resolve, reject) => {
		docker.modem.followProgress(stream, (error: Error | null) =>
			error ? reject(error) : resolve(),
		);
	});
};

const removeSablier = async () => {
	await docker
		.getContainer(SABLIER_CONTAINER)
		.remove({ force: true })
		.catch(() => {});
};

// docker_swarm provider: Sablier scales the labelled services between 0 and 1 replica.
const startSablier = async () => {
	await removeSablier();
	await pullImage(SABLIER_IMAGE);
	const container = await docker.createContainer({
		name: SABLIER_CONTAINER,
		Image: SABLIER_IMAGE,
		Cmd: ["start", "--provider.name=docker_swarm"],
		HostConfig: {
			RestartPolicy: { Name: "always" },
			Binds: ["/var/run/docker.sock:/var/run/docker.sock"],
		},
		NetworkingConfig: {
			EndpointsConfig: { "hoistlane-network": {} },
		},
	});
	await container.start();
};

const writePluginToMainConfig = (enabled: boolean) => {
	const current = readMainConfig();
	if (!current) {
		throw new Error("Traefik main config (traefik.yml) not found");
	}
	const config = (parse(current) as MainTraefikConfig | null) ?? {};
	writeMainConfig(stringify(withSablierPlugin(config, enabled)));
};

const setServiceLabels = async (appName: string, enabled: boolean) => {
	const labels = sablierServiceLabels(appName);
	const flags = Object.entries(labels).map(([key, value]) =>
		enabled
			? `--label-add ${quote([key])}=${quote([value])}`
			: `--label-rm ${quote([key])}`,
	);
	// Service labels are not part of the task template, so this does not restart the app.
	await execAsync(
		`docker service update --detach ${flags.join(" ")} ${quote([appName])}`,
	).catch((error) =>
		console.error(`Could not update the sleep labels of ${appName}`, error),
	);
};

const applyToApplication = async (applicationId: string, enabled: boolean) => {
	const application = await findApplicationById(applicationId);
	const active = isIdleSleepActive(application, enabled);
	await setServiceLabels(application.appName, active);
	for (const domain of application.domains) {
		await manageDomain(application, domain);
	}
	const previews = await findPreviewDeploymentsByApplicationId(applicationId);
	for (const preview of previews) {
		await setServiceLabels(preview.appName, active);
		if (preview.domain) {
			await manageDomain(
				{ ...application, appName: preview.appName },
				preview.domain,
			);
		}
	}
};

const sleepingApplicationIds = async () =>
	(
		await db.query.applications.findMany({
			where: and(
				isNotNull(applications.idleSleepMinutes),
				isNull(applications.serverId),
			),
			columns: { applicationId: true },
		})
	).map((app) => app.applicationId);

/**
 * Experimental. Installs or removes Sablier and the Traefik plugin on the
 * Hoistlane server, then re-applies every app that has idle sleep set.
 */
export const applyIdleSleep = async (enabled: boolean) => {
	if (!enabled) {
		await updateWebServerSettings({ idleSleepEnabled: false });
		for (const id of await sleepingApplicationIds()) {
			await applyToApplication(id, false);
		}
		await removeSablier();
	} else {
		await startSablier();
	}
	writePluginToMainConfig(enabled);
	await writeTraefikSetup({
		env: await readEnvironmentVariableList("hoistlane-traefik"),
		additionalPorts: await readPorts("hoistlane-traefik"),
	});
	if (enabled) {
		await updateWebServerSettings({ idleSleepEnabled: true });
		for (const id of await sleepingApplicationIds()) {
			await applyToApplication(id, true);
		}
	}
};

export const updateApplicationIdleSleep = async (
	applicationId: string,
	idleSleepMinutes: number | null,
) => {
	const application = await findApplicationById(applicationId);
	if (idleSleepMinutes && application.serverId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Idle sleep only works for apps on the Hoistlane server for now",
		});
	}
	await db
		.update(applications)
		.set({ idleSleepMinutes })
		.where(eq(applications.applicationId, applicationId));
	const settings = await getWebServerSettings();
	await applyToApplication(applicationId, !!settings?.idleSleepEnabled);
};
