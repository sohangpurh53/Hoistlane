"use client";
import { Link, useRouterState } from "@tanstack/react-router";
import {
	Bell,
	ChevronRight,
	ChevronsUpDown,
	Loader2,
	Search,
	Star,
	Trash2,
	Wrench,
} from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import { TruncateTooltip } from "~/components/shared/truncate-tooltip";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "~/components/ui/breadcrumb";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "~/components/ui/command";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import { Separator } from "~/components/ui/separator";
import {
	SIDEBAR_COOKIE_NAME,
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
	useSidebar,
} from "~/components/ui/sidebar";
import { authClient } from "~/lib/auth-client";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import { NoServerBanner } from "../dashboard/billing/no-server-banner";
import { TrialBanner } from "../dashboard/billing/trial-banner";
import { AddOrganization } from "../dashboard/organization/handle-organization";
import { openCommandPalette } from "../dashboard/search-command";
import { DialogAction } from "../shared/dialog-action";
import { Logo } from "../shared/logo";
import { Button } from "../ui/button";
import { TimeBadge } from "../ui/time-badge";
import {
	allSettingsLinks,
	type EnabledOpts,
	filterEnabled,
	findActiveLink,
	getSettingsArea,
	MAIN_NAV,
	type NavLink,
	type NavLocation,
	SETTINGS_NAV,
	TOOLS_NAV,
} from "./navigation";
import { TopBarSlotProvider } from "./top-bar-slot";
import { UpdateServerButton } from "./update-server";
import { UserNav } from "./user-nav";

const TOOLS_OPEN_KEY = "hoistlane:nav-tools-open";

function readToolsOpen(): boolean {
	try {
		return window.localStorage.getItem(TOOLS_OPEN_KEY) === "true";
	} catch {
		return false;
	}
}

function writeToolsOpen(open: boolean) {
	try {
		window.localStorage.setItem(TOOLS_OPEN_KEY, String(open));
	} catch {}
}

interface Props {
	children: React.ReactNode;
}

function LogoWrapper() {
	return <SidebarLogo />;
}

function SidebarLogo() {
	const { state } = useSidebar();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: user } = api.user.get.useQuery();
	const { data: session } = api.user.session.useQuery();
	const {
		data: organizations,
		refetch,
		isLoading,
	} = api.organization.all.useQuery();
	const { mutateAsync: deleteOrganization, isPending: isRemoving } =
		api.organization.delete.useMutation();
	const { mutateAsync: setDefaultOrganization, isPending: isSettingDefault } =
		api.organization.setDefault.useMutation();
	const { isMobile } = useSidebar();
	const { data: activeOrganization } = api.organization.active.useQuery();

	const { data: invitations, refetch: refetchInvitations } =
		api.user.getInvitations.useQuery();
	const { data: ownershipTransfer } = api.ownershipTransfer.incoming.useQuery(
		undefined,
		{ enabled: isCloud === false },
	);
	const pendingCount = (invitations?.length ?? 0) + (ownershipTransfer ? 1 : 0);

	const [_activeTeam, setActiveTeam] = useState<
		typeof activeOrganization | null
	>(null);
	const [organizationSelectorOpen, setOrganizationSelectorOpen] =
		useState(false);

	useEffect(() => {
		if (activeOrganization) {
			setActiveTeam(activeOrganization);
		}
	}, [activeOrganization]);

	const renderNotificationBell = (buttonClassName?: string) => (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={cn("relative", buttonClassName)}
				>
					<Bell className="size-4" />
					{pendingCount > 0 && (
						<span className="absolute top-0 right-0 flex size-4 items-center justify-center rounded-full bg-info text-xs text-background">
							{pendingCount}
						</span>
					)}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" side={"right"} className="w-80">
				<DropdownMenuLabel>Pending Invitations</DropdownMenuLabel>
				<div className="flex flex-col gap-2">
					{ownershipTransfer && (
						<DropdownMenuItem
							asChild
							className="flex flex-col items-start gap-1 p-3"
						>
							<Link to="/ownership-transfer">
								<div className="font-medium">Instance ownership transfer</div>
								<div className="text-xs text-muted-foreground break-words">
									From: {ownershipTransfer.fromUser.email}
								</div>
								<div className="text-xs text-muted-foreground">
									Expires:{" "}
									{new Date(ownershipTransfer.expiresAt).toLocaleString()}
								</div>
							</Link>
						</DropdownMenuItem>
					)}
					{invitations && invitations.length > 0 ? (
						invitations.map((invitation) => (
							<div key={invitation.id} className="flex flex-col gap-2">
								<DropdownMenuItem
									className="flex flex-col items-start gap-1 p-3"
									onSelect={(e) => e.preventDefault()}
								>
									<div className="font-medium">
										{invitation?.organization?.name}
									</div>
									<div className="text-xs text-muted-foreground">
										Expires: {new Date(invitation.expiresAt).toLocaleString()}
									</div>
									<div className="text-xs text-muted-foreground">
										Role: {invitation.role}
									</div>
								</DropdownMenuItem>
								<DialogAction
									title="Accept Invitation"
									description="Are you sure you want to accept this invitation?"
									type="default"
									onClick={async () => {
										const { error } =
											await authClient.organization.acceptInvitation({
												invitationId: invitation.id,
											});

										if (error) {
											toast.error(
												error.message || "Error accepting invitation",
											);
										} else {
											toast.success("Invitation accepted successfully");
											await refetchInvitations();
											await refetch();
										}
									}}
								>
									<Button size="sm" variant="secondary">
										Accept Invitation
									</Button>
								</DialogAction>
							</div>
						))
					) : pendingCount === 0 ? (
						<DropdownMenuItem disabled>No pending invitations</DropdownMenuItem>
					) : null}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);

	return (
		<>
			{isLoading ? (
				<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[5vh] pt-4">
					<Loader2 className="animate-spin size-4" />
				</div>
			) : (
				<SidebarMenu className="gap-0">
					<div className="flex items-center">
						{/* Organization Logo and Selector */}
						<SidebarMenuItem className="min-w-0 flex-1">
							{/* pl-1 keeps the 24px logo box on the same axis as the 16px nav icons in both states. */}
							<Popover
								open={organizationSelectorOpen}
								onOpenChange={setOrganizationSelectorOpen}
							>
								<PopoverTrigger asChild>
									<SidebarMenuButton
										size="lg"
										className="pl-1 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground group-data-[collapsible=icon]:p-1!"
									>
										<div className="flex min-w-0 flex-1 items-center gap-2">
											<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
												<Logo
													className="size-5 transition-all group-data-[collapsible=icon]:size-4"
													logoUrl={activeOrganization?.logo || undefined}
												/>
											</div>
											<div className="flex flex-col items-start min-w-0 flex-1 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0">
												<div className="flex items-center gap-1.5 min-w-0 w-full">
													<TruncateTooltip
														text={
															activeOrganization?.name ?? "Select Organization"
														}
														className="text-sm font-medium"
													/>
												</div>
											</div>
										</div>
										<ChevronsUpDown className="ml-auto shrink-0 transition-opacity duration-200 ease-linear group-data-[collapsible=icon]:opacity-0" />
									</SidebarMenuButton>
								</PopoverTrigger>
								<PopoverContent
									className="w-96 p-0"
									align="start"
									side={isMobile ? "bottom" : "right"}
									sideOffset={4}
								>
									<Command>
										<CommandInput
											placeholder="Search organizations..."
											className="h-9"
										/>
										<CommandList className="max-h-[min(60vh,24rem)]">
											<CommandEmpty>No organizations found.</CommandEmpty>
											<CommandGroup heading="Organizations">
												{organizations?.map((org) => {
													const isDefault =
														org.members?.[0]?.isDefault ?? false;
													return (
														<CommandItem
															key={org.id}
															value={org.name}
															onSelect={async () => {
																setOrganizationSelectorOpen(false);
																await authClient.organization.setActive({
																	organizationId: org.id,
																});
																window.location.reload();
															}}
															className="flex items-center justify-between gap-1"
														>
															<div className="flex min-w-0 flex-1 items-center gap-2">
																<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
																	<Logo
																		className={cn(
																			"transition-all",
																			state === "collapsed"
																				? "size-4"
																				: "size-5",
																		)}
																		logoUrl={org.logo ?? undefined}
																	/>
																</div>
																<span className="truncate">{org.name}</span>
															</div>

															<div
																className="flex shrink-0 items-center gap-2"
																onClick={(e) => e.stopPropagation()}
																onKeyDown={(e) => e.stopPropagation()}
															>
																<Button
																	variant="ghost"
																	size="icon"
																	className={cn(
																		"group",
																		isDefault
																			? "hover:bg-warning/10"
																			: "hover:bg-info/10",
																	)}
																	isLoading={isSettingDefault && !isDefault}
																	disabled={isDefault}
																	onClick={async (e) => {
																		if (isDefault) return;
																		e.stopPropagation();
																		await setDefaultOrganization({
																			organizationId: org.id,
																		})
																			.then(() => {
																				refetch();
																				toast.success(
																					"Default organization updated",
																				);
																			})
																			.catch((error) => {
																				toast.error(
																					error?.message ||
																						"Error setting default organization",
																				);
																			});
																	}}
																	title={
																		isDefault
																			? "Default organization"
																			: "Set as default"
																	}
																>
																	{isDefault ? (
																		<Star
																			fill="#eab308"
																			stroke="#eab308"
																			className="size-4 text-warning"
																		/>
																	) : (
																		<Star
																			fill="none"
																			stroke="currentColor"
																			className="size-4 text-gray-400 group-hover:text-info transition-colors"
																		/>
																	)}
																</Button>
																{org.ownerId === session?.user?.id && (
																	<>
																		<AddOrganization organizationId={org.id} />
																		<DialogAction
																			title="Delete Organization"
																			description="Are you sure you want to delete this organization?"
																			type="destructive"
																			onClick={async () => {
																				await deleteOrganization({
																					organizationId: org.id,
																				})
																					.then(() => {
																						refetch();
																						toast.success(
																							"Organization deleted successfully",
																						);
																					})
																					.catch((error) => {
																						toast.error(
																							error?.message ||
																								"Error deleting organization",
																						);
																					});
																			}}
																		>
																			<Button
																				aria-label="Delete"
																				variant="ghost"
																				size="icon"
																				className="group hover:bg-destructive/10"
																				isLoading={isRemoving}
																			>
																				<Trash2 className="size-4 text-primary group-hover:text-destructive" />
																			</Button>
																		</DialogAction>
																	</>
																)}
															</div>
														</CommandItem>
													);
												})}
											</CommandGroup>
										</CommandList>
										{(isCloud || user?.isInstanceOwner) && (
											<div className="border-t p-1">
												<AddOrganization />
											</div>
										)}
									</Command>
								</PopoverContent>
							</Popover>
						</SidebarMenuItem>

						{/* Expanded slot: the bell shrinks out of the row while the sidebar collapses. Visibility is transitioned so it stays visible until the animation ends. */}
						<SidebarMenuItem className="ml-2 w-10 shrink-0 transition-[width,margin,opacity,visibility] duration-200 ease-linear group-data-[collapsible=icon]:invisible group-data-[collapsible=icon]:ml-0 group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:overflow-hidden group-data-[collapsible=icon]:opacity-0">
							{renderNotificationBell()}
						</SidebarMenuItem>
					</div>

					{/* Collapsed slot: the bell row grows under the logo instead of jumping into place. */}
					<SidebarMenuItem className="invisible grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,margin,opacity,visibility] duration-200 ease-linear group-data-[collapsible=icon]:visible group-data-[collapsible=icon]:mt-2 group-data-[collapsible=icon]:grid-rows-[1fr] group-data-[collapsible=icon]:opacity-100">
						<div className="min-h-0 overflow-hidden">
							{renderNotificationBell("size-8 p-1.5")}
						</div>
					</SidebarMenuItem>
				</SidebarMenu>
			)}
		</>
	);
}

function MobileCloser() {
	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const { setOpenMobile, isMobile } = useSidebar();

	useEffect(() => {
		if (isMobile) {
			setOpenMobile(false);
		}
	}, [pathname, isMobile, setOpenMobile]);

	return null;
}
function NavItemLink({ item, isActive }: { item: NavLink; isActive: boolean }) {
	return (
		<SidebarMenuButton asChild tooltip={item.title} isActive={isActive}>
			<Link
				to={item.url}
				search={item.search}
				aria-current={isActive ? "page" : undefined}
				className="flex w-full items-center gap-2"
			>
				<item.icon className={cn(isActive && "text-sidebar-primary")} />
				<span>{item.title}</span>
			</Link>
		</SidebarMenuButton>
	);
}

function NavItems({
	items,
	activeItem,
}: {
	items: NavLink[];
	activeItem?: NavLink;
}) {
	return (
		<>
			{items.map((item) => (
				<SidebarMenuItem key={`${item.title}-${item.url}`}>
					<NavItemLink item={item} isActive={item === activeItem} />
				</SidebarMenuItem>
			))}
		</>
	);
}

function ToolsGroup({
	items,
	activeItem,
}: {
	items: NavLink[];
	activeItem?: NavLink;
}) {
	const { state, isMobile } = useSidebar();
	const containsActive = !!activeItem && items.includes(activeItem);
	const [open, setOpen] = useState(() => containsActive || readToolsOpen());

	useEffect(() => {
		if (containsActive) setOpen(true);
	}, [containsActive]);

	if (items.length === 0) return null;

	// Sub-menus are hidden in the icon-only sidebar, so show the tools as plain icons there.
	if (state === "collapsed" && !isMobile) {
		return <NavItems items={items} activeItem={activeItem} />;
	}

	return (
		<Collapsible
			asChild
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				writeToolsOpen(next);
			}}
			className="group/collapsible"
		>
			<SidebarMenuItem>
				<CollapsibleTrigger asChild>
					<SidebarMenuButton tooltip="Tools">
						<Wrench />
						<span>Tools</span>
						<ChevronRight
							aria-hidden
							className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
						/>
					</SidebarMenuButton>
				</CollapsibleTrigger>
				<CollapsibleContent>
					<SidebarMenuSub>
						{items.map((item) => {
							const isActive = item === activeItem;
							return (
								<SidebarMenuSubItem key={item.url}>
									<SidebarMenuSubButton asChild isActive={isActive}>
										<Link
											to={item.url}
											aria-current={isActive ? "page" : undefined}
										>
											<item.icon />
											<span>{item.title}</span>
										</Link>
									</SidebarMenuSubButton>
								</SidebarMenuSubItem>
							);
						})}
					</SidebarMenuSub>
				</CollapsibleContent>
			</SidebarMenuItem>
		</Collapsible>
	);
}

function SearchButton() {
	const [isMac, setIsMac] = useState(false);
	useEffect(() => {
		setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
	}, []);

	return (
		<Button
			variant="outline"
			size="sm"
			onClick={openCommandPalette}
			aria-label="Search and run commands"
			aria-keyshortcuts="Control+K Meta+K"
			className="text-muted-foreground max-sm:size-10 max-sm:px-0 sm:w-56 sm:justify-start"
		>
			<Search aria-hidden />
			<span className="hidden sm:inline">Search…</span>
			<kbd className="pointer-events-none ml-auto hidden rounded border bg-muted px-1.5 font-mono text-[10px] font-medium sm:inline">
				{isMac ? "⌘" : "Ctrl"} K
			</kbd>
		</Button>
	);
}

function DefaultBreadcrumb({
	crumbs,
}: {
	crumbs: { title: string; url?: string; search?: Record<string, string> }[];
}) {
	return (
		<Breadcrumb className="min-w-0">
			<BreadcrumbList className="flex-nowrap">
				{crumbs.map((crumb, index) => {
					const isLast = index === crumbs.length - 1;
					return (
						<Fragment key={`${crumb.title}-${index}`}>
							<BreadcrumbItem
								className={cn("min-w-0", !isLast && "max-sm:hidden")}
							>
								{isLast || !crumb.url ? (
									<BreadcrumbPage className="truncate">
										{crumb.title}
									</BreadcrumbPage>
								) : (
									<BreadcrumbLink asChild>
										<Link to={crumb.url} search={crumb.search}>
											{crumb.title}
										</Link>
									</BreadcrumbLink>
								)}
							</BreadcrumbItem>
							{!isLast && <BreadcrumbSeparator className="max-sm:hidden" />}
						</Fragment>
					);
				})}
			</BreadcrumbList>
		</Breadcrumb>
	);
}

export default function Page({ children }: Props) {
	const [defaultOpen, setDefaultOpen] = useState<boolean | undefined>(
		undefined,
	);
	const [isLoaded, setIsLoaded] = useState(false);
	const [breadcrumbSlot, setBreadcrumbSlot] = useState<HTMLElement | null>(
		null,
	);

	useEffect(() => {
		const cookieValue = document.cookie
			.split("; ")
			.find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`))
			?.split("=")[1];

		setDefaultOpen(cookieValue === undefined ? true : cookieValue === "true");
		setIsLoaded(true);
	}, []);

	const pathname = useRouterState({
		select: (s) => (s.resolvedLocation ?? s.location).pathname,
	});
	const tab = useRouterState({
		select: (s) => {
			const value = (
				(s.resolvedLocation ?? s.location).search as {
					tab?: unknown;
				}
			).tab;
			return typeof value === "string" ? value : undefined;
		},
	});
	const location: NavLocation = { pathname, tab };
	const { data: auth } = api.user.get.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: hoistlaneVersion } =
		api.settings.getHoistlaneVersion.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();

	const opts: EnabledOpts = { auth, permissions, isCloud: !!isCloud };
	const mainItems = filterEnabled(MAIN_NAV, opts);
	const toolItems = filterEnabled(TOOLS_NAV, opts);
	const activeItem = findActiveLink(
		[...mainItems, ...toolItems, SETTINGS_NAV],
		location,
	);

	// Project pages render a richer breadcrumb (project / environment / service switchers) into the slot.
	const pageOwnsBreadcrumb = pathname.startsWith("/dashboard/project");
	const area = getSettingsArea(pathname);
	const subItem =
		activeItem === SETTINGS_NAV
			? findActiveLink(allSettingsLinks(), location)
			: area
				? findActiveLink(area.links, location)
				: undefined;
	const crumbs = activeItem
		? [
				{
					title: activeItem.title,
					url: activeItem.url,
					search: activeItem.search,
				},
				...(subItem ? [{ title: subItem.title, url: subItem.url }] : []),
			]
		: [];

	if (!isLoaded) {
		return <div className="w-full h-screen bg-background" />;
	}

	return (
		<SidebarProvider
			defaultOpen={defaultOpen}
			open={defaultOpen}
			onOpenChange={(open) => {
				setDefaultOpen(open);

				// biome-ignore lint/suspicious/noDocumentCookie: this sets the cookie to keep the sidebar state.
				document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}`;
			}}
			style={
				{
					"--sidebar-width": "19.5rem",
					"--sidebar-width-mobile": "19.5rem",
				} as React.CSSProperties
			}
		>
			<MobileCloser />
			<Sidebar collapsible="icon" variant="floating">
				<SidebarHeader>
					<LogoWrapper />
				</SidebarHeader>
				<SidebarContent>
					<SidebarGroup>
						<SidebarMenu>
							<NavItems items={mainItems} activeItem={activeItem} />
							<ToolsGroup items={toolItems} activeItem={activeItem} />
						</SidebarMenu>
					</SidebarGroup>
				</SidebarContent>
				<SidebarFooter>
					<SidebarMenu className="flex flex-col gap-2">
						<NavItems items={[SETTINGS_NAV]} activeItem={activeItem} />
						{!isCloud && permissions?.organization.update && (
							<SidebarMenuItem>
								<UpdateServerButton />
							</SidebarMenuItem>
						)}
						<SidebarMenuItem>
							<UserNav />
						</SidebarMenuItem>
						{hoistlaneVersion && (
							// -mt-2 cancels the parent gap so the collapsed row takes no space.
							<div className="grid grid-rows-[1fr] overflow-hidden transition-[grid-template-rows,margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-2 group-data-[collapsible=icon]:grid-rows-[0fr] group-data-[collapsible=icon]:opacity-0">
								<div className="flex min-h-0 w-full flex-col gap-2 px-3 text-center text-xs text-muted-foreground md:w-[calc(var(--sidebar-width)-2rem)]">
									<div>Version {hoistlaneVersion}</div>
								</div>
							</div>
						)}
					</SidebarMenu>
				</SidebarFooter>
				<SidebarRail />
			</Sidebar>
			<SidebarInset className="min-w-0">
				{isCloud === true && <TrialBanner />}
				{isCloud === true && <NoServerBanner />}
				<header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
					<div className="flex w-full min-w-0 items-center justify-between gap-2 px-2 sm:px-4">
						<div className="flex min-w-0 flex-1 items-center gap-2">
							<SidebarTrigger className="size-10 shrink-0 sm:-ml-1 sm:size-8" />
							<Separator
								orientation="vertical"
								className="mr-1 h-4 shrink-0 max-sm:hidden"
							/>
							<div className="flex min-w-0 flex-1 items-center">
								{!pageOwnsBreadcrumb && <DefaultBreadcrumb crumbs={crumbs} />}
								<div
									ref={setBreadcrumbSlot}
									className="flex min-w-0 flex-1 items-center empty:hidden"
								/>
							</div>
						</div>
						<div className="flex shrink-0 items-center gap-2">
							<SearchButton />
							{!isCloud && (
								<div className="hidden lg:block">
									<TimeBadge />
								</div>
							)}
						</div>
					</div>
				</header>

				<TopBarSlotProvider value={breadcrumbSlot}>
					<div className="flex flex-col w-full min-w-0 p-2 pt-0 sm:p-4 sm:pt-0">
						{children}
					</div>
				</TopBarSlotProvider>
			</SidebarInset>
		</SidebarProvider>
	);
}
