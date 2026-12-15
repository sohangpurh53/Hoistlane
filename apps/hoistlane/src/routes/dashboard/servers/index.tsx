import { createFileRoute, redirect } from "@tanstack/react-router";
import { ServersPage } from "~/components/dashboard/servers/servers-page";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/servers/")({
	validateSearch: (search: Record<string, unknown>): { success?: boolean } =>
		search.success === true || search.success === "true"
			? { success: true }
			: {},
	beforeLoad: async ({ context }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/home" });
		}
	},
	loader: async ({ context }) => {
		await context.trpc.settings.isCloud.prefetch();
	},
	head: ({ matches }) => pageTitle(matches, "Servers"),
	component: Page,
});

function Page() {
	const { success } = Route.useSearch();
	return <ServersPage showWelcome={success} />;
}
