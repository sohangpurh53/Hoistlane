import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import {
	allSettingsLinks,
	type EnabledOpts,
	filterEnabled,
	filterGroups,
	findActiveLink,
	type NavGroup,
	type NavLink,
	SETTINGS_GROUPS,
} from "~/components/layouts/navigation";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";

export function useNavOpts(): EnabledOpts {
	const { data: auth } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	return { auth, permissions, isCloud: !!isCloud };
}

export function usePathname() {
	return useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
}

export function useSettingsGroups(): NavGroup[] {
	return filterGroups(SETTINGS_GROUPS, useNavOpts());
}

export function SettingsSideNav() {
	const groups = useSettingsGroups();
	const pathname = usePathname();
	const active = findActiveLink(allSettingsLinks(), { pathname });

	return (
		<nav aria-label="Settings" className="flex flex-col gap-5">
			{groups.map((group) => (
				<div key={group.title} className="flex flex-col gap-1">
					<h2 className="px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
						{group.title}
					</h2>
					<ul className="flex flex-col gap-0.5">
						{group.items.map((item) => {
							const isActive = item === active;
							return (
								<li key={item.url}>
									<Link
										to={item.url}
										aria-current={isActive ? "page" : undefined}
										className={cn(
											"flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
											isActive && "bg-muted font-medium text-foreground",
										)}
									>
										<item.icon
											aria-hidden
											className={cn("size-4", isActive && "text-brand")}
										/>
										{item.title}
									</Link>
								</li>
							);
						})}
					</ul>
				</div>
			))}
		</nav>
	);
}

export function SettingsGroupList() {
	const groups = useSettingsGroups();

	return (
		<div className="flex flex-col gap-6">
			{groups.map((group) => (
				<section key={group.title} className="flex flex-col gap-2">
					<h2 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
						{group.title}
					</h2>
					<ul className="divide-y overflow-hidden rounded-xl border bg-background">
						{group.items.map((item) => (
							<li key={item.url}>
								<Link
									to={item.url}
									className="flex min-h-14 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
								>
									<item.icon
										aria-hidden
										className="size-5 shrink-0 text-muted-foreground"
									/>
									<span className="flex min-w-0 flex-1 flex-col">
										<span className="text-sm font-medium">{item.title}</span>
										{item.description && (
											<span className="truncate text-xs text-muted-foreground">
												{item.description}
											</span>
										)}
									</span>
									<ChevronRight
										aria-hidden
										className="size-4 shrink-0 text-muted-foreground"
									/>
								</Link>
							</li>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

export function AreaTabs({
	links,
	label,
}: {
	links: NavLink[];
	label: string;
}) {
	const pathname = usePathname();
	const visible = filterEnabled(links, useNavOpts());
	const active = findActiveLink(visible, { pathname });

	if (visible.length < 2) return null;

	return (
		<nav
			aria-label={label}
			className="-mx-2 overflow-x-auto px-2 sm:mx-0 sm:px-0"
		>
			<ul className="flex w-max gap-1 border-b">
				{visible.map((link) => {
					const isActive = link === active;
					return (
						<li key={link.title}>
							<Link
								to={link.url}
								search={link.search}
								aria-current={isActive ? "page" : undefined}
								className={cn(
									"-mb-px flex min-h-10 items-center gap-2 border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
									isActive && "border-brand font-medium text-foreground",
								)}
							>
								<link.icon aria-hidden className="size-4" />
								{link.title}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
