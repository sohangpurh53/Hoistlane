import { quote } from "shell-quote";
import {
	BUILD_OUT_OF_MEMORY_MESSAGE,
	isBuildOutOfMemory,
} from "../builders/out-of-memory";
import { ExecError } from "../process/ExecError";
import { execAsync, execAsyncRemote } from "../process/execAsync";

const LOG_TAIL_LINES = 30;
const FALLBACK_MESSAGE = "Error building";

export const formatBuildLogTail = (log: string, maxLines = LOG_TAIL_LINES) =>
	log.trim().split("\n").slice(-maxLines).join("\n").trim();

// No exit code on a remote ExecError means the SSH connection failed, so the host can't serve the log.
const isConnectionFailure = (error: ExecError) =>
	!!error.serverId && error.exitCode === undefined;

export const readBuildLogTail = async (
	logPath: string,
	serverId?: string | null,
): Promise<string | null> => {
	try {
		const command = `tail -n ${LOG_TAIL_LINES} ${quote([logPath])}`;
		const { stdout } = serverId
			? await execAsyncRemote(serverId, command)
			: await execAsync(command);
		return formatBuildLogTail(stdout);
	} catch {
		return null;
	}
};

// ExecError.message no longer carries the build output; the log tail does.
export const getBuildErrorMessage = async (
	error: unknown,
	logPath: string,
	serverId?: string | null,
): Promise<string> => {
	if (!(error instanceof ExecError)) {
		return (error instanceof Error && error.message) || FALLBACK_MESSAGE;
	}
	if (isConnectionFailure(error)) {
		return error.message;
	}

	const tail = await readBuildLogTail(logPath, serverId);
	if (isBuildOutOfMemory(error, tail ?? "")) {
		return tail
			? `${BUILD_OUT_OF_MEMORY_MESSAGE}\n\n${tail}`
			: BUILD_OUT_OF_MEMORY_MESSAGE;
	}
	return tail || FALLBACK_MESSAGE;
};

/** Short, single-reason message stored on the deployment row for the UI. */
export const getDeploymentErrorSummary = (
	error: unknown,
	logTail: string | null,
): string => {
	if (!(error instanceof ExecError)) {
		return (error instanceof Error && error.message) || FALLBACK_MESSAGE;
	}
	if (isBuildOutOfMemory(error, logTail ?? "")) {
		return BUILD_OUT_OF_MEMORY_MESSAGE;
	}
	if (isConnectionFailure(error) || error.exitCode === undefined) {
		return error.message;
	}
	return `Build failed with exit code ${error.exitCode}. Check the logs for details.`;
};
