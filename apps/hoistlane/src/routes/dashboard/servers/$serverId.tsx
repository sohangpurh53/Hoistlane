import { createFileRoute, redirect } from "@tanstack/react-router";
import { ServerPage } from "~/components/dashboard/servers/server-page";
import { pageTitle } from "~/lib/head";
import {
	isServerTab,
	LOCAL_SERVER_ID,
	type ServerTab,
} from "~/lib/server-tabs";

export const Route = createFileRoute("/dashboard/servers/$serverId")({
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: ServerTab; step?: string } => ({
		...(isServerTab(search.tab) && search.tab !== "overview"
			? { tab: search.tab }
			: {}),
		...(typeof search.step === "string" ? { step: search.step } : {}),
	}),
	beforeLoad: async ({ context, params }) => {
		const user = await context.trpc.user.get.fetch().catch(() => null);
		if ((user?.role ?? "member") === "member") {
			throw redirect({ to: "/dashboard/home" });
		}
		if (params.serverId === LOCAL_SERVER_ID) {
			const isCloud = await context.trpc.settings.isCloud.fetch();
			if (isCloud) throw redirect({ to: "/dashboard/servers" });
		}
	},
	loader: async ({ context, params }) => {
		await context.trpc.settings.isCloud.prefetch();
		if (params.serverId === LOCAL_SERVER_ID)
			return { name: "Hoistlane server" };
		const server = await context.trpc.server.one
			.fetch({ serverId: params.serverId })
			.catch(() => null);
		return { name: server?.name ?? "Server" };
	},
	head: ({ matches, loaderData }) =>
		pageTitle(matches, `Server: ${loaderData?.name ?? ""}`),
	component: Page,
});

function Page() {
	const { serverId } = Route.useParams();
	const { tab, step } = Route.useSearch();
	return <ServerPage serverId={serverId} tab={tab} setupStep={step} />;
}
