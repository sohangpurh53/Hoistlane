import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/overview")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: string; subtab?: string } => ({
		tab: typeof search.tab === "string" ? search.tab : undefined,
		subtab: typeof search.subtab === "string" ? search.subtab : undefined,
	}),
	beforeLoad: ({ search }) => {
		if (search.tab === "domains") {
			throw redirect({ to: "/dashboard/domains", search: { tab: "all" } });
		}
		if (search.tab === "deployments") {
			throw redirect({
				to: "/dashboard/deployments",
				search: search.subtab === "queue" ? { tab: "queue" } : {},
			});
		}
		throw redirect({
			to: "/dashboard/home",
			search: {
				tab: search.tab ?? "services",
				...(search.subtab ? { subtab: search.subtab } : {}),
			},
		});
	},
});
