export const BUILD_CANCELLED_MESSAGE = "Build cancelled.";

export class BuildCancelledError extends Error {
	constructor() {
		super(BUILD_CANCELLED_MESSAGE);
		this.name = "BuildCancelledError";
	}
}

// Long enough for the killed build to unwind and reach its error handler.
const CANCEL_WINDOW_MS = 60_000;

const cancelRequests = new Map<string, number>();

const serverKey = (serverId?: string | null) => serverId || "local";

export const markBuildsCancelled = (
	serverId?: string | null,
	now = Date.now(),
) => {
	cancelRequests.set(serverKey(serverId), now);
};

/**
 * Cancelling kills every build process on the server, and the build then fails
 * like any other. A deployment that started before the cancel and fails soon
 * after it was stopped on purpose, not broken.
 */
export const wasBuildCancelled = (
	serverId: string | null | undefined,
	deploymentCreatedAt: string | undefined,
	now = Date.now(),
) => {
	const cancelledAt = cancelRequests.get(serverKey(serverId));
	if (cancelledAt === undefined || now - cancelledAt > CANCEL_WINDOW_MS) {
		return false;
	}
	if (!deploymentCreatedAt) return true;
	return new Date(deploymentCreatedAt).getTime() <= cancelledAt;
};
