import { createFileRoute, redirect } from "@tanstack/react-router";

// Build settings now live on each server's page; the Hoistlane server's is the closest match.
export const Route = createFileRoute("/dashboard/settings/deployments")({
	beforeLoad: () => {
		throw redirect({
			to: "/dashboard/servers/$serverId",
			params: { serverId: "local" },
			search: { tab: "builds" },
		});
	},
});
