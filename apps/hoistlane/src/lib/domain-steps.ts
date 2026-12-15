export const DOMAIN_STEPS = [
	{
		title: "Address",
		description: "Where people reach this service.",
		fields: [
			"serviceName",
			"mode",
			"host",
			"subdomain",
			"rootDomainId",
			"path",
		],
	},
	{
		title: "Routing",
		description: "How requests reach the container.",
		fields: [
			"internalPath",
			"stripPath",
			"port",
			"useCustomEntrypoint",
			"customEntrypoint",
			"middlewares",
		],
	},
	{
		title: "HTTPS & performance",
		description: "Certificates, compression and security headers.",
		fields: [
			"https",
			"certificateType",
			"customCertResolver",
			"compress",
			"securityHeaders",
		],
	},
] as const;

export type DomainField = (typeof DOMAIN_STEPS)[number]["fields"][number];

/** The step to show when a submit fails, so the user lands on the first broken field. */
export function firstStepWithError(errorFields: readonly string[]): number {
	const index = DOMAIN_STEPS.findIndex((step) =>
		step.fields.some((field) => errorFields.includes(field)),
	);
	return index === -1 ? 0 : index;
}
