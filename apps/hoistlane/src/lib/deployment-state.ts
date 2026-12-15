import type { StatusKind } from "~/components/shared/status-badge";

/**
 * The backend only stores running/done/error/cancelled plus errorMessage. The richer
 * states below are read from the error message and the log text until the backend
 * stores them as real statuses.
 */
const OOM_PATTERN =
	/out of memory|\boom[-\s]?kill(?:ed)?\b|exit code:?\s*137\b|signal:\s*killed/i;
const WAITING_RAM_PATTERN = /waiting for (?:free )?ram/i;
const ROLLED_BACK_PATTERN = /\brolled back\b|\brolling back to\b/i;

export interface DeploymentStateInput {
	status?: string | null;
	errorMessage?: string | null;
	waitingForMemory?: boolean | null;
}

function lastNonEmptyLine(text: string): string {
	const lines = text.split(/\r?\n/);
	for (let i = lines.length - 1; i >= 0; i--) {
		const line = lines[i]?.trim();
		if (line) return line;
	}
	return "";
}

export function getDeploymentState(
	deployment: DeploymentStateInput,
	logText = "",
): StatusKind {
	const errorText = deployment.errorMessage ?? "";

	switch (deployment.status) {
		case "running":
			if (deployment.waitingForMemory) return "waiting-ram";
			// The waiting message repeats while the build is held back, so it is the last line only while waiting.
			return WAITING_RAM_PATTERN.test(lastNonEmptyLine(logText))
				? "waiting-ram"
				: "building";
		case "error":
			if (OOM_PATTERN.test(errorText) || OOM_PATTERN.test(logText)) {
				return "oom";
			}
			if (ROLLED_BACK_PATTERN.test(errorText)) return "rolled-back";
			return "error";
		case "done":
			return ROLLED_BACK_PATTERN.test(errorText) ? "rolled-back" : "done";
		case "cancelled":
			return "cancelled";
		case "queued":
			return "queued";
		default:
			return "stopped";
	}
}

/** Maps a BullMQ / in-memory queue job state to a badge. */
export function getQueueJobState(state: string | null | undefined): StatusKind {
	switch (state) {
		case "active":
			return "building";
		case "completed":
			return "done";
		case "failed":
			return "error";
		case "cancelled":
			return "cancelled";
		default:
			return "queued";
	}
}

export interface DeploymentSummary {
	kind: StatusKind;
	title: string;
	detail?: string;
}

/** Text for the summary card above the log. Returns undefined when the badge says enough. */
export function summarizeDeployment(
	deployment: DeploymentStateInput,
	logText = "",
): DeploymentSummary | undefined {
	const kind = getDeploymentState(deployment, logText);
	const errorText = deployment.errorMessage?.trim() || undefined;

	switch (kind) {
		case "waiting-ram":
			return {
				kind,
				title: "Waiting for free RAM",
				detail: lastNonEmptyLine(logText),
			};
		case "oom":
			return {
				kind,
				title: "The build ran out of memory",
				detail:
					errorText ??
					"Free up memory on the server, raise the build memory limit, or build on another server.",
			};
		case "rolled-back":
			return {
				kind,
				title: "The new version was rolled back",
				detail: errorText,
			};
		case "error":
			return {
				kind,
				title: "The deployment failed",
				detail: errorText ?? "Check the log below for the first error.",
			};
		default:
			return undefined;
	}
}

export function formatDuration(
	startedAt?: string | null,
	finishedAt?: string | null,
	now = Date.now(),
): string | undefined {
	if (!startedAt) return undefined;
	const start = new Date(startedAt).getTime();
	const end = finishedAt ? new Date(finishedAt).getTime() : now;
	if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
		return undefined;
	}
	const seconds = Math.floor((end - start) / 1000);
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
	return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
