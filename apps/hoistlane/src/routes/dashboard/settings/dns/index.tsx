import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/settings/dns/")({
	beforeLoad: () => {
		throw redirect({ to: "/dashboard/domains", search: { tab: "dns" } });
	},
});
