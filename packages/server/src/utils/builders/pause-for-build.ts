import { db } from "@hoistlane/server/db";
import {
	applications,
	type BuildPausedApp,
	buildPausedApps,
} from "@hoistlane/server/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { quote } from "shell-quote";
import { execAsync, execAsyncRemote } from "../process/execAsync";

const runOn = (serverId: string | null | undefined, command: string) =>
	serverId ? execAsyncRemote(serverId, command) : execAsync(command);

export const appendBuildLog = async (
	serverId: string | null | undefined,
	logPath: string,
	message: string,
) => {
	try {
		await runOn(serverId, `echo ${quote([message])} >> ${quote([logPath])}`);
	} catch (error) {
		console.error("Failed to write to the deployment log", error);
	}
};

// Global-mode services and missing services report nothing, so they are never paused.
export const readServiceReplicas = async (
	appName: string,
	serverId: string | null | undefined,
): Promise<number | null> => {
	try {
		const { stdout } = await runOn(
			serverId,
			`docker service inspect ${quote([appName])} --format '{{if .Spec.Mode.Replicated}}{{.Spec.Mode.Replicated.Replicas}}{{end}}'`,
		);
		const value = stdout.trim();
		return /^\d+$/.test(value) ? Number.parseInt(value, 10) : null;
	} catch {
		return null;
	}
};

export const scaleService = (
	appName: string,
	serverId: string | null | undefined,
	replicas: number,
) =>
	runOn(
		serverId,
		`docker service scale --detach ${quote([appName])}=${Math.trunc(replicas)}`,
	);

/**
 * Scales apps marked "pause during builds" on the build server to 0.
 * Only applications are considered, so databases and compose stacks are never touched.
 */
export const pauseAppsForBuild = async ({
	serverId,
	deploymentId,
	logPath,
	excludeApplicationId,
}: {
	serverId: string | null | undefined;
	deploymentId: string;
	logPath: string;
	excludeApplicationId?: string | null;
}) => {
	const candidates = await db.query.applications.findMany({
		where: and(
			eq(applications.pauseDuringBuilds, true),
			serverId
				? eq(applications.serverId, serverId)
				: isNull(applications.serverId),
		),
		columns: { applicationId: true, appName: true },
	});
	let paused = 0;
	for (const app of candidates) {
		if (app.applicationId === excludeApplicationId) continue;
		const alreadyPaused = await db.query.buildPausedApps.findFirst({
			where: eq(buildPausedApps.applicationId, app.applicationId),
		});
		if (alreadyPaused) continue;
		const replicas = await readServiceReplicas(app.appName, serverId);
		if (!replicas) continue;

		// Recorded before scaling so a crash in between still restores the app.
		await db.insert(buildPausedApps).values({
			applicationId: app.applicationId,
			appName: app.appName,
			serverId: serverId ?? null,
			deploymentId,
			previousReplicas: replicas,
		});
		try {
			await scaleService(app.appName, serverId, 0);
		} catch (error) {
			await db
				.delete(buildPausedApps)
				.where(eq(buildPausedApps.applicationId, app.applicationId));
			console.error(`Could not pause ${app.appName}`, error);
			continue;
		}
		await appendBuildLog(
			serverId,
			logPath,
			`Paused ${app.appName} to free RAM`,
		);
		paused++;
	}
	return paused;
};

const restorePausedApp = async (
	row: BuildPausedApp,
	logPath?: string | null,
) => {
	try {
		await scaleService(row.appName, row.serverId, row.previousReplicas);
	} catch (error) {
		// Left in the table so the next restore (or startup) tries again.
		console.error(`Could not restart ${row.appName} after the build`, error);
		return false;
	}
	await db
		.delete(buildPausedApps)
		.where(eq(buildPausedApps.applicationId, row.applicationId));
	if (logPath) {
		await appendBuildLog(row.serverId, logPath, `Restarted ${row.appName}`);
	}
	return true;
};

export const restoreAppsPausedForBuild = async (
	deploymentId: string,
	logPath?: string | null,
) => {
	const rows = await db.query.buildPausedApps.findMany({
		where: eq(buildPausedApps.deploymentId, deploymentId),
	});
	let restored = 0;
	for (const row of rows) {
		if (await restorePausedApp(row, logPath)) restored++;
	}
	return restored;
};

// Builds never survive a restart, so every app still paused belongs to a dead build.
export const restoreAllPausedApps = async () => {
	try {
		const rows = await db.query.buildPausedApps.findMany();
		let restored = 0;
		for (const row of rows) {
			if (await restorePausedApp(row)) restored++;
		}
		if (rows.length > 0) {
			console.log(
				`Restarted ${restored} of ${rows.length} app(s) paused for builds`,
			);
		}
		return restored;
	} catch (error) {
		console.error("Failed to restore apps paused for builds", error);
		return 0;
	}
};
