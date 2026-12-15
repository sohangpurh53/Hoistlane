import {
	type DeploymentStateInput,
	getDeploymentState,
} from "~/lib/deployment-state";

export interface AttentionSummary {
	failed: number;
	outOfMemory: number;
	building: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Counts the deployments worth a look: failures in the last day and builds running now. */
export function summarizeAttention(
	deployments: readonly (DeploymentStateInput & { createdAt: string })[],
	now: number,
): AttentionSummary {
	const summary: AttentionSummary = { failed: 0, outOfMemory: 0, building: 0 };
	for (const deployment of deployments) {
		const state = getDeploymentState(deployment);
		if (state === "building" || state === "waiting-ram") {
			summary.building += 1;
			continue;
		}
		if (now - new Date(deployment.createdAt).getTime() > DAY_MS) continue;
		if (state === "oom") {
			summary.outOfMemory += 1;
			summary.failed += 1;
		} else if (state === "error") {
			summary.failed += 1;
		}
	}
	return summary;
}
