const BUILD_PROCESSES = {
	application: [
		"docker build",
		"docker buildx build",
		"nixpacks build",
		"railpack prepare",
		"pack build",
	],
	compose: ["docker compose"],
} as const;

// "[d]ocker build" matches "docker build" but not the shell running this
// command, whose own command line contains the pattern text.
const toSelfSafePattern = (name: string) => `[${name[0]}]${name.slice(1)}`;

export const getKillBuildCommand = (type: "application" | "compose") =>
	BUILD_PROCESSES[type]
		.map((name) => `pkill -2 -f '${toSelfSafePattern(name)}' || true`)
		.join("; ");
