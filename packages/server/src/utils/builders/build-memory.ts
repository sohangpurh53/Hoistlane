import { db } from "@hoistlane/server/db";
import { deployments, server } from "@hoistlane/server/db/schema";
import { getWebServerSettings } from "@hoistlane/server/services/web-server-settings";
import { eq } from "drizzle-orm";
import { quote } from "shell-quote";
import { execAsync, execAsyncRemote, sleep } from "../process/execAsync";
import { BuildCancelledError, wasBuildCancelled } from "./build-cancel";
import { pauseAppsForBuild } from "./pause-for-build";

export const DEFAULT_BUILD_MEMORY_REQUIRED_MB = 1536;
export const DEFAULT_BUILD_WAIT_TIMEOUT_SEC = 900;
export const BUILD_MEMORY_CHECK_INTERVAL_MS = 15_000;
// Scaled-down tasks need a moment to exit before their RAM shows up as available.
export const PAUSE_SETTLE_MS = 5_000;

export const READ_MEM_AVAILABLE_COMMAND =
	"awk '/MemAvailable/ {print $2}' /proc/meminfo";

export type BuildMemorySettings = {
	buildMemoryRequiredMb: number;
	buildWaitTimeoutSec: number;
};

export const parseMemAvailableMb = (stdout: string): number | null => {
	const value = stdout.trim();
	if (!/^\d+$/.test(value)) return null;
	return Math.floor(Number.parseInt(value, 10) / 1024);
};

// Returns null when the host can't report it (no /proc/meminfo, SSH error): the build then runs unchecked.
export const readMemAvailableMb = async (
	serverId?: string | null,
): Promise<number | null> => {
	try {
		const { stdout } = serverId
			? await execAsyncRemote(serverId, READ_MEM_AVAILABLE_COMMAND)
			: await execAsync(READ_MEM_AVAILABLE_COMMAND);
		return parseMemAvailableMb(stdout);
	} catch {
		return null;
	}
};

export const formatGb = (mb: number) => `${Number((mb / 1024).toFixed(1))} GB`;

export const formatWaitDuration = (seconds: number) => {
	if (seconds < 60) return `${seconds} s`;
	return `${Number((seconds / 60).toFixed(1))} min`;
};

export const getWaitingForMemoryMessage = (
	requiredMb: number,
	availableMb: number,
	intervalMs = BUILD_MEMORY_CHECK_INTERVAL_MS,
) =>
	`Waiting for free RAM (needs ${formatGb(requiredMb)}, available ${formatGb(availableMb)}). Checking again in ${formatWaitDuration(Math.round(intervalMs / 1000))}…`;

export const getNotEnoughMemoryMessage = (
	requiredMb: number,
	availableMb: number,
	timeoutSec: number,
) =>
	`Not enough free RAM to build (needs ${formatGb(requiredMb)}, available ${formatGb(availableMb)} after ${formatWaitDuration(timeoutSec)}). Free RAM, add swap, or build the image externally.`;

export const getBuildMemorySettings = async (
	serverId?: string | null,
): Promise<BuildMemorySettings> => {
	const fallback = {
		buildMemoryRequiredMb: DEFAULT_BUILD_MEMORY_REQUIRED_MB,
		buildWaitTimeoutSec: DEFAULT_BUILD_WAIT_TIMEOUT_SEC,
	};
	try {
		const settings = serverId
			? await db.query.server.findFirst({
					where: eq(server.serverId, serverId),
					columns: { buildMemoryRequiredMb: true, buildWaitTimeoutSec: true },
				})
			: await getWebServerSettings();
		return {
			buildMemoryRequiredMb:
				settings?.buildMemoryRequiredMb ?? fallback.buildMemoryRequiredMb,
			buildWaitTimeoutSec:
				settings?.buildWaitTimeoutSec ?? fallback.buildWaitTimeoutSec,
		};
	} catch (error) {
		console.error("Failed to read the build memory settings", error);
		return fallback;
	}
};

const appendDeploymentLog = async (
	serverId: string | null | undefined,
	logPath: string,
	message: string,
) => {
	const command = `echo ${quote([message])} >> ${quote([logPath])}`;
	try {
		if (serverId) {
			await execAsyncRemote(serverId, command);
		} else {
			await execAsync(command);
		}
	} catch (error) {
		console.error("Failed to write to the deployment log", error);
	}
};

export const waitForBuildMemory = async ({
	serverId,
	logPath,
	buildMemoryRequiredMb,
	buildWaitTimeoutSec,
	intervalMs = BUILD_MEMORY_CHECK_INTERVAL_MS,
	sleepFn = sleep,
	nowFn = Date.now,
	onShortMemory,
	onWaitingChange,
	isCancelled,
}: BuildMemorySettings & {
	serverId?: string | null;
	logPath: string;
	intervalMs?: number;
	sleepFn?: (ms: number) => Promise<unknown>;
	nowFn?: () => number;
	onShortMemory?: () => Promise<number>;
	onWaitingChange?: (waiting: boolean) => Promise<void>;
	isCancelled?: () => boolean;
}) => {
	if (buildMemoryRequiredMb <= 0) return;

	const startedAt = nowFn();
	let available = await readMemAvailableMb(serverId);
	let waited = false;

	if (
		available !== null &&
		available < buildMemoryRequiredMb &&
		onShortMemory
	) {
		const paused = await onShortMemory();
		if (paused > 0) {
			await sleepFn(PAUSE_SETTLE_MS);
			available = await readMemAvailableMb(serverId);
			waited = true;
		}
	}

	let flagged = false;
	try {
		while (available !== null && available < buildMemoryRequiredMb) {
			// No build process exists yet, so Cancel's pkill cannot stop this wait.
			if (isCancelled?.()) {
				throw new BuildCancelledError();
			}
			if (nowFn() - startedAt >= buildWaitTimeoutSec * 1000) {
				throw new Error(
					getNotEnoughMemoryMessage(
						buildMemoryRequiredMb,
						available,
						buildWaitTimeoutSec,
					),
				);
			}
			if (!flagged && onWaitingChange) {
				flagged = true;
				await onWaitingChange(true);
			}
			await appendDeploymentLog(
				serverId,
				logPath,
				getWaitingForMemoryMessage(
					buildMemoryRequiredMb,
					available,
					intervalMs,
				),
			);
			waited = true;
			await sleepFn(intervalMs);
			available = await readMemAvailableMb(serverId);
		}
	} finally {
		if (flagged && onWaitingChange) await onWaitingChange(false);
	}

	if (waited) {
		await appendDeploymentLog(
			serverId,
			logPath,
			available === null
				? "Could not read free RAM, starting the build."
				: `Enough free RAM (available ${formatGb(available)}), starting the build.`,
		);
	}
};

/**
 * Reads the build server's settings and blocks until it has enough free RAM.
 * With a deployment, apps marked "pause during builds" are paused first; they are
 * restored when the deployment's status is finalised.
 */
export const waitForFreeBuildMemory = async (
	serverId: string | null | undefined,
	logPath: string,
	deployment?: { deploymentId: string; applicationId?: string | null },
) => {
	const settings = await getBuildMemorySettings(serverId);
	const waitStartedAt = new Date().toISOString();
	await waitForBuildMemory({
		serverId,
		logPath,
		...settings,
		onShortMemory: deployment
			? () =>
					pauseAppsForBuild({
						serverId,
						logPath,
						deploymentId: deployment.deploymentId,
						excludeApplicationId: deployment.applicationId,
					})
			: undefined,
		isCancelled: () => wasBuildCancelled(serverId, waitStartedAt),
		onWaitingChange: deployment
			? (waiting) =>
					setDeploymentWaitingForMemory(deployment.deploymentId, waiting)
			: undefined,
	});
};

// The flag only feeds the dashboard badge, so a failed write must not fail the build.
const setDeploymentWaitingForMemory = async (
	deploymentId: string,
	waitingForMemory: boolean,
) => {
	try {
		await db
			.update(deployments)
			.set({ waitingForMemory })
			.where(eq(deployments.deploymentId, deploymentId));
	} catch (error) {
		console.error("Failed to update the waiting-for-RAM flag", error);
	}
};

// Docker-image apps only pull an image, so they never wait for build RAM.
export const applicationNeedsBuild = (application: { sourceType: string }) =>
	application.sourceType !== "docker";

type ComposeServices = { services?: Record<string, unknown> | null };

export const composeSpecHasBuild = (spec: ComposeServices | null) => {
	// An unreadable file may still build, so only skip when we know it doesn't.
	if (!spec) return true;
	return Object.values(spec.services ?? {}).some(
		(service) =>
			typeof service === "object" &&
			service !== null &&
			"build" in service &&
			(service as { build?: unknown }).build !== undefined &&
			(service as { build?: unknown }).build !== null,
	);
};
