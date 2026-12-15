import { createFileRoute } from "@tanstack/react-router";
import { DomainsPage } from "~/components/dashboard/domains/domains-page";
import { type DomainsTab, isDomainsTab } from "~/lib/domains-tabs";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/domains")({
	validateSearch: (search: Record<string, unknown>): { tab?: DomainsTab } =>
		isDomainsTab(search.tab) && search.tab !== "root"
			? { tab: search.tab }
			: {},
	loader: async ({ context }) => {
		await context.trpc.settings.isCloud.prefetch();
	},
	head: ({ matches }) => pageTitle(matches, "Domains"),
	component: Page,
});

function Page() {
	const { tab } = Route.useSearch();
	return <DomainsPage tab={tab} />;
}
