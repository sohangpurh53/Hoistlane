import { ExecError } from "../process/ExecError";

export const BUILD_OUT_OF_MEMORY_MESSAGE =
	"Build ran out of memory. Free RAM, add swap, or build the image externally (GitHub Actions + Docker image source).";

// 137 = 128 + SIGKILL, which is what the kernel OOM killer sends.
export const OOM_EXIT_CODE = 137;

const OOM_LOG_PATTERNS = [
	/signal: killed/i,
	/exit code: 137/i,
	/\bKilled\b/,
	/cannot allocate memory/i,
];

export const logShowsOutOfMemory = (log: string) =>
	OOM_LOG_PATTERNS.some((pattern) => pattern.test(log));

export const isBuildOutOfMemory = (error: unknown, logTail = "") => {
	if (error instanceof ExecError && error.exitCode === OOM_EXIT_CODE) {
		return true;
	}
	return logShowsOutOfMemory(logTail);
};

export const formatMemoryLimit = (bytes: number | null | undefined) => {
	if (!bytes || bytes <= 0) return "none";
	const mb = bytes / (1024 * 1024);
	if (mb >= 1024) return `${Number((mb / 1024).toFixed(1))} GB`;
	return `${Math.round(mb)} MB`;
};

export const getAppOutOfMemoryMessage = (limitBytes?: number | null) =>
	`App ran out of memory (limit ${formatMemoryLimit(limitBytes)}). Raise its memory limit or reduce its usage.`;
