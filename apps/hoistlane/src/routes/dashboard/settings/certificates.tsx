import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/settings/certificates")({
	beforeLoad: () => {
		throw redirect({
			to: "/dashboard/domains",
			search: { tab: "certificates" },
		});
	},
});
