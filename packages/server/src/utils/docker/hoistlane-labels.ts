export interface HoistlaneResourceMetadata {
	organizationId: string;
	projectId: string;
	projectName: string;
	environmentId: string;
	environmentName: string;
	applicationId: string;
	applicationName: string;
	serviceName?: string;
}

const HOISTLANE_LABEL_PREFIX = "hoistlane";

export const buildHoistlaneLabels = (
	metadata: HoistlaneResourceMetadata,
): Record<string, string> => ({
	[`${HOISTLANE_LABEL_PREFIX}.organization.id`]: metadata.organizationId,
	[`${HOISTLANE_LABEL_PREFIX}.project.id`]: metadata.projectId,
	[`${HOISTLANE_LABEL_PREFIX}.project`]: metadata.projectName,
	[`${HOISTLANE_LABEL_PREFIX}.environment.id`]: metadata.environmentId,
	[`${HOISTLANE_LABEL_PREFIX}.environment`]: metadata.environmentName,
	[`${HOISTLANE_LABEL_PREFIX}.application.id`]: metadata.applicationId,
	[`${HOISTLANE_LABEL_PREFIX}.application`]: metadata.applicationName,
	...(metadata.serviceName
		? { [`${HOISTLANE_LABEL_PREFIX}.service`]: metadata.serviceName }
		: {}),
});
