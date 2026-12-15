import { Link, useNavigate } from "@tanstack/react-router";
import copy from "copy-to-clipboard";
import {
	ChevronDown,
	Copy,
	ExternalLink,
	Server,
	ServerOff,
} from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { AdvanceBreadcrumb } from "~/components/shared/advance-breadcrumb";
import { EmptyState } from "~/components/shared/empty-state";
import { StatusBadge, type StatusKind } from "~/components/shared/status-badge";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
	SERVICE_TAB_LABELS,
	type ServiceTab,
	type SettingsSection,
	TAB_SHORTCUTS,
} from "~/lib/service-tabs";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";

export interface ServiceServer {
	name?: string | null;
	ipAddress?: string | null;
	isInactive?: boolean;
}

function ServerChip({ server }: { server: ServiceServer }) {
	const { data: panelIp } = api.settings.getIp.useQuery(undefined, {
		enabled: !server.ipAddress,
	});
	const ip = server.ipAddress || panelIp;
	const name = server.name || "Hoistlane server";

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					className={cn(
						"max-w-full min-w-0",
						server.isInactive && "border-destructive/50 text-destructive",
					)}
				>
					<Server aria-hidden />
					<span className="truncate">{name}</span>
					{server.isInactive && <span>(inactive)</span>}
					<ChevronDown aria-hidden className="opacity-60" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="min-w-52">
				<DropdownMenuLabel className="flex flex-col">
					{name}
					{ip && (
						<span className="font-mono text-xs font-normal text-muted-foreground">
							{ip}
						</span>
					)}
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				{ip && (
					<DropdownMenuItem
						onSelect={() => {
							copy(ip);
							toast.success("IP address copied");
						}}
					>
						<Copy aria-hidden />
						Copy IP address
					</DropdownMenuItem>
				)}
				<DropdownMenuItem asChild>
					<Link to="/dashboard/servers">
						<Server aria-hidden />
						Open servers
					</Link>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

interface HeaderProps {
	icon: React.ReactNode;
	name?: string;
	description?: string | null;
	appName?: string;
	status: StatusKind;
	server: ServiceServer;
	domainUrl?: string;
	/** Small edit/icon buttons next to the name. */
	editButton?: React.ReactNode;
	actions?: React.ReactNode;
}

export function ServiceHeader({
	icon,
	name,
	description,
	appName,
	status,
	server,
	domainUrl,
	editButton,
	actions,
}: HeaderProps) {
	return (
		<header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
			<div className="flex min-w-0 flex-1 gap-3">
				<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40">
					{icon}
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
						<h1
							className="min-w-0 truncate text-xl font-semibold tracking-tight"
							title={name}
						>
							{name}
						</h1>
						<div aria-live="polite">
							<StatusBadge status={status} />
						</div>
						{editButton}
					</div>
					{description && (
						<p className="text-sm text-muted-foreground">{description}</p>
					)}
					<div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground">
						<ServerChip server={server} />
						{domainUrl && (
							<a
								href={domainUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="flex min-w-0 items-center gap-1 rounded-sm text-brand-text underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
							>
								<span className="truncate">
									{domainUrl.replace(/^https?:\/\//, "")}
								</span>
								<ExternalLink aria-hidden className="size-3.5 shrink-0" />
							</a>
						)}
						{appName && (
							<span className="min-w-0 truncate font-mono text-xs">
								{appName}
							</span>
						)}
					</div>
				</div>
			</div>
			{actions}
		</header>
	);
}

export interface ServiceTabDef {
	value: ServiceTab;
	content: React.ReactNode;
	hidden?: boolean;
}

const SHORTCUT_BY_TAB = Object.fromEntries(
	Object.entries(TAB_SHORTCUTS).map(([key, tab]) => [tab, key]),
) as Partial<Record<ServiceTab, string>>;

/** Tabs on md+, a section dropdown on phones so no tab hides off-screen. */
export function ServiceTabs({
	tabs,
	value,
	onValueChange,
}: {
	tabs: ServiceTabDef[];
	value: ServiceTab;
	onValueChange: (value: ServiceTab) => void;
}) {
	const visible = tabs.filter((tab) => !tab.hidden);
	const active = visible.some((tab) => tab.value === value)
		? value
		: (visible[0]?.value ?? "overview");

	return (
		<Tabs
			value={active}
			onValueChange={(next) => onValueChange(next as ServiceTab)}
			className="min-w-0 gap-4"
		>
			<div className="md:hidden">
				<Select
					value={active}
					onValueChange={(next) => onValueChange(next as ServiceTab)}
				>
					<SelectTrigger aria-label="Section" className="w-full">
						<span className="text-muted-foreground">Section:</span>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{visible.map((tab) => (
							<SelectItem key={tab.value} value={tab.value}>
								{SERVICE_TAB_LABELS[tab.value]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<div className="relative hidden md:block">
				<TabsList
					variant="line"
					className="h-auto w-full justify-start gap-0 overflow-x-auto border-b p-0 no-scrollbar"
				>
					{visible.map((tab) => (
						<TabsTrigger
							key={tab.value}
							value={tab.value}
							title={
								SHORTCUT_BY_TAB[tab.value]
									? `Shortcut: g then ${SHORTCUT_BY_TAB[tab.value]}`
									: undefined
							}
							className="-mb-px flex-none rounded-none border-0 border-b-2 border-transparent px-3 py-2 data-[state=active]:border-brand data-[state=active]:shadow-none"
						>
							{SERVICE_TAB_LABELS[tab.value]}
						</TabsTrigger>
					))}
				</TabsList>
				<div
					aria-hidden
					className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background lg:hidden"
				/>
			</div>
			{visible.map((tab) => (
				<TabsContent key={tab.value} value={tab.value} className="min-w-0">
					{tab.content}
				</TabsContent>
			))}
		</Tabs>
	);
}

export interface SettingsSectionDef {
	id: string;
	title: string;
	description?: string;
	content: React.ReactNode;
	hidden?: boolean;
	tone?: "danger";
}

/** The Settings tab: stacked sections with a sticky jump list on wide screens. */
export function SettingsSections({
	sections,
	focus,
}: {
	sections: SettingsSectionDef[];
	focus?: string;
}) {
	const visible = sections.filter((section) => !section.hidden);

	const jumpTo = (id: string) => {
		document
			.getElementById(`settings-${id}`)
			?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	useEffect(() => {
		if (!focus) return;
		const timer = setTimeout(() => jumpTo(focus), 50);
		return () => clearTimeout(timer);
	}, [focus]);

	return (
		<div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-8">
			<nav
				aria-label="Settings sections"
				className="lg:sticky lg:top-4 lg:self-start"
			>
				<div className="lg:hidden">
					<Select onValueChange={jumpTo}>
						<SelectTrigger aria-label="Jump to section" className="w-full">
							<SelectValue placeholder="Jump to section" />
						</SelectTrigger>
						<SelectContent>
							{visible.map((section) => (
								<SelectItem key={section.id} value={section.id}>
									{section.title}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				<ul className="hidden flex-col gap-0.5 lg:flex">
					{visible.map((section) => (
						<li key={section.id}>
							<button
								type="button"
								onClick={() => jumpTo(section.id)}
								className={cn(
									"w-full rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
									section.tone === "danger" && "text-destructive",
								)}
							>
								{section.title}
							</button>
						</li>
					))}
				</ul>
			</nav>
			<div className="flex min-w-0 flex-col gap-10">
				{visible.map((section) => (
					<section
						key={section.id}
						id={`settings-${section.id}`}
						aria-labelledby={`settings-${section.id}-title`}
						className="flex scroll-mt-4 flex-col gap-4"
					>
						<div className="flex flex-col gap-1 border-b pb-2">
							<h2
								id={`settings-${section.id}-title`}
								className={cn(
									"text-base font-semibold",
									section.tone === "danger" && "text-destructive",
								)}
							>
								{section.title}
							</h2>
							{section.description && (
								<p className="text-sm text-muted-foreground">
									{section.description}
								</p>
							)}
						</div>
						{section.content}
					</section>
				))}
			</div>
		</div>
	);
}

export function DangerZone({ children }: { children: React.ReactNode }) {
	return (
		<div className="flex flex-col divide-y rounded-lg border border-destructive/30">
			{children}
		</div>
	);
}

export function DangerZoneItem({
	title,
	description,
	action,
}: {
	title: string;
	description: string;
	action: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex flex-col gap-0.5">
				<span className="text-sm font-medium">{title}</span>
				<span className="text-sm text-muted-foreground">{description}</span>
			</div>
			<div className="shrink-0">{action}</div>
		</div>
	);
}

interface PageProps {
	header: React.ReactNode;
	tabs: ServiceTabDef[];
	tab: ServiceTab;
	/** When the server is disabled by the plan, nothing but the notice is shown. */
	inactiveServerName?: string | null;
}

export function ServicePage({
	header,
	tabs,
	tab,
	inactiveServerName,
}: PageProps) {
	const navigate = useNavigate();

	return (
		<div className="flex min-w-0 flex-col gap-6 pb-10">
			<AdvanceBreadcrumb />
			{header}
			{inactiveServerName ? (
				<EmptyState
					icon={ServerOff}
					title={`The server ${inactiveServerName} is disabled`}
					description="Your current plan doesn't include enough servers. Add servers to your plan to manage this service again."
					action={
						<Button asChild>
							<Link to="/dashboard/settings/billing">Go to billing</Link>
						</Button>
					}
				/>
			) : (
				<ServiceTabs
					tabs={tabs}
					value={tab}
					onValueChange={(next) =>
						navigate({
							to: ".",
							search: (prev: Record<string, unknown>) => {
								const { section: _section, ...rest } = prev;
								return { ...rest, tab: next };
							},
						})
					}
				/>
			)}
		</div>
	);
}

export function useOpenSettingsSection() {
	const navigate = useNavigate();
	return (section: SettingsSection) =>
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				tab: "settings" as const,
				section,
			}),
		});
}
