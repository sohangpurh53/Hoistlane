import { createFileRoute } from "@tanstack/react-router";
import { SettingsGroupList } from "~/components/dashboard/settings/layout/settings-nav";
import { pageTitle } from "~/lib/head";

export const Route = createFileRoute("/dashboard/settings/")({
	head: ({ matches }) => pageTitle(matches, "Settings"),
	component: SettingsHome,
});

function SettingsHome() {
	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
			<div className="flex flex-col gap-1">
				<h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
				<p className="text-sm text-muted-foreground">
					Your account, your organization and the services Hoistlane connects
					to. Servers and domains have their own pages in the menu.
				</p>
			</div>
			<SettingsGroupList />
		</div>
	);
}
