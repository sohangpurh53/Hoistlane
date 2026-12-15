import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import {
	AreaTabs,
	SettingsSideNav,
	usePathname,
} from "~/components/dashboard/settings/layout/settings-nav";
import { getSettingsArea } from "~/components/layouts/navigation";

export const Route = createFileRoute("/dashboard/settings")({
	component: SettingsLayout,
});

// The two-column layout starts at lg because the expanded app sidebar already takes ~300px.
function SettingsLayout() {
	const pathname = usePathname();
	const area = getSettingsArea(pathname);
	const isIndex = pathname.replace(/\/$/, "") === "/dashboard/settings";

	if (area) {
		return (
			<div className="flex min-w-0 flex-col gap-4">
				<AreaTabs links={area.links} label={area.parent.title} />
				<Outlet />
			</div>
		);
	}

	if (isIndex) {
		return <Outlet />;
	}

	return (
		<div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
			<aside className="hidden shrink-0 lg:sticky lg:top-4 lg:block lg:w-52 xl:w-56">
				<SettingsSideNav />
			</aside>
			<div className="flex min-w-0 flex-1 flex-col gap-3">
				<Link
					to="/dashboard/settings"
					className="-ml-1 flex min-h-10 w-fit items-center gap-1 rounded-md px-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
				>
					<ChevronLeft aria-hidden className="size-4" />
					Settings
				</Link>
				<Outlet />
			</div>
		</div>
	);
}
