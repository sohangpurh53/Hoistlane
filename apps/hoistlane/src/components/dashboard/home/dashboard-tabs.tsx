import { useNavigate } from "@tanstack/react-router";
import { ShowOverviewBackups } from "~/components/dashboard/overview/show-overview-backups";
import { ShowOverviewServices } from "~/components/dashboard/overview/show-overview-services";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { api } from "~/utils/api";
import { DashboardHeader, ShowHome } from "./show-home";

export const DASHBOARD_TABS = ["overview", "services", "backups"] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];

const DEFAULT_TAB: DashboardTab = "overview";

export function isDashboardTab(value: unknown): value is DashboardTab {
	return DASHBOARD_TABS.includes(value as DashboardTab);
}

export function DashboardTabs({ tab }: { tab?: string }) {
	const navigate = useNavigate();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canSeeServices = !!permissions?.service.read;
	const canSeeBackups =
		canSeeServices &&
		!!permissions?.backup.read &&
		!!permissions?.volumeBackup.read;

	const allowed: Record<DashboardTab, boolean> = {
		overview: true,
		services: canSeeServices,
		backups: canSeeBackups,
	};
	const activeTab: DashboardTab =
		isDashboardTab(tab) && allowed[tab] ? tab : DEFAULT_TAB;

	const setTab = (value: string) => {
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => {
				const { tab: _tab, subtab: _subtab, ...rest } = prev;
				return value === DEFAULT_TAB ? rest : { ...rest, tab: value };
			},
			replace: true,
		});
	};

	if (!canSeeServices) {
		return (
			<div className="flex min-w-0 flex-col gap-6">
				<DashboardHeader />
				<ShowHome />
			</div>
		);
	}

	return (
		<div className="flex min-w-0 flex-col gap-6">
			<DashboardHeader />
			<Tabs value={activeTab} onValueChange={setTab} className="min-w-0">
				<TabsList className="self-start">
					<TabsTrigger value="overview">Overview</TabsTrigger>
					<TabsTrigger value="services">Services</TabsTrigger>
					{canSeeBackups && <TabsTrigger value="backups">Backups</TabsTrigger>}
				</TabsList>
				<TabsContent value="overview">
					<ShowHome />
				</TabsContent>
				<TabsContent value="services">
					<ShowOverviewServices />
				</TabsContent>
				{canSeeBackups && (
					<TabsContent value="backups">
						<ShowOverviewBackups />
					</TabsContent>
				)}
			</Tabs>
		</div>
	);
}
