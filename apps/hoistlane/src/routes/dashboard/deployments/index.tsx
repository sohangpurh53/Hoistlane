import { createFileRoute, redirect } from "@tanstack/react-router";
import { DeploymentsPage } from "~/components/dashboard/deployments/deployments-page";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/deployments/")({
	validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
		tab: search.tab === "queue" ? "queue" : undefined,
	}),
	beforeLoad: async ({ context }) => {
		const permissions = await context.trpc.user.getPermissions
			.fetch()
			.catch(() => null);
		if (permissions && !permissions.deployment.read) {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	head: ({ matches }) => pageTitle(matches, "Deployments"),
	component: Page,
});

function Page() {
	const { tab } = Route.useSearch();
	return <DeploymentsPage view={tab === "queue" ? "queue" : "all"} />;
}
