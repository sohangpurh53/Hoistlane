"use client";

import { useNavigate, useRouterState } from "@tanstack/react-router";
import { BookIcon, CircuitBoard, GlobeIcon, Plus, SunMoon } from "lucide-react";
import { useTheme } from "next-themes";
import React from "react";
import {
	extractServices,
	type Services,
} from "~/components/dashboard/settings/users/add-permissions";
import {
	MariadbIcon,
	MongodbIcon,
	MysqlIcon,
	PostgresqlIcon,
	RedisIcon,
} from "~/components/icons/data-tools-icons";
import {
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
} from "~/components/ui/command";
import { SIGN_IN_REQUIREMENT_PATH } from "~/lib/sign-in-requirement";
import { api } from "~/utils/api";
import {
	allSettingsLinks,
	DOMAINS_AREA,
	type EnabledOpts,
	filterEnabled,
	MAIN_NAV,
	SERVERS_AREA,
	TOOLS_NAV,
} from "../layouts/navigation";
import { StatusTooltip } from "../shared/status-tooltip";

const OPEN_EVENT = "hoistlane:open-command-palette";

export function openCommandPalette() {
	window.dispatchEvent(new Event(OPEN_EVENT));
}

// Extended Services type to include environmentId and environmentName for search navigation
type SearchServices = Services & {
	environmentId: string;
	environmentName: string;
};

const extractAllServicesFromProject = (project: any): SearchServices[] => {
	const allServices: SearchServices[] = [];

	// Iterate through all environments in the project
	project.environments?.forEach((environment: any) => {
		const environmentServices = extractServices(environment);
		const servicesWithEnvironmentId: SearchServices[] = environmentServices.map(
			(service) => ({
				...service,
				environmentId: environment.environmentId,
				environmentName: environment.name,
			}),
		);
		allServices.push(...servicesWithEnvironmentId);
	});

	return allServices;
};

export const SearchCommand = () => {
	const navigate = useNavigate();
	const [open, setOpen] = React.useState(false);
	const [search, setSearch] = React.useState("");
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const { data: session } = api.user.session.useQuery();
	const enabled = !!session && pathname !== SIGN_IN_REQUIREMENT_PATH;
	const { data } = api.project.all.useQuery(undefined, { enabled });
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery(undefined, {
		enabled,
	});

	const { data: auth } = api.user.get.useQuery(undefined, { enabled });
	const { resolvedTheme, setTheme } = useTheme();

	React.useEffect(() => {
		if (!enabled) return;
		// Ctrl/Cmd+J is kept as an alias for people used to the old shortcut.
		const down = (e: KeyboardEvent) => {
			if (
				(e.code === "KeyK" || e.code === "KeyJ") &&
				(e.metaKey || e.ctrlKey)
			) {
				e.preventDefault();
				setOpen((open) => !open);
			}
		};
		const openPalette = () => setOpen(true);

		document.addEventListener("keydown", down);
		window.addEventListener(OPEN_EVENT, openPalette);
		return () => {
			document.removeEventListener("keydown", down);
			window.removeEventListener(OPEN_EVENT, openPalette);
		};
	}, [enabled]);

	const opts: EnabledOpts = { auth, permissions, isCloud: !!isCloud };
	const canSeeServers = filterEnabled(MAIN_NAV, opts).some(
		(link) => link.url === "/dashboard/servers",
	);
	const goToLinks = [
		...filterEnabled(MAIN_NAV, opts),
		...filterEnabled(TOOLS_NAV, opts),
		...filterEnabled(SERVERS_AREA, opts),
		...filterEnabled(DOMAINS_AREA, opts),
		...filterEnabled(allSettingsLinks(), opts),
	];

	const run = (action: () => unknown) => {
		setOpen(false);
		action();
	};

	return (
		<div>
			<CommandDialog open={open} onOpenChange={setOpen}>
				<CommandInput
					placeholder="Search pages, projects, services or actions"
					value={search}
					onValueChange={setSearch}
				/>
				<CommandList>
					<CommandEmpty>No results found.</CommandEmpty>
					<CommandGroup heading={"Projects"}>
						<>
							{data?.map((project) => {
								// Find default environment from accessible environments, or fall back to first accessible environment
								const defaultEnvironment =
									project.environments.find(
										(environment) => environment.isDefault,
									) || project?.environments?.[0];

								if (!defaultEnvironment) return null;

								return (
									<CommandItem
										key={project.projectId}
										onSelect={() => {
											navigate({
												to: "/dashboard/project/$projectId/environment/$environmentId",
												params: {
													projectId: project.projectId,
													environmentId: defaultEnvironment.environmentId,
												},
											});
											setOpen(false);
										}}
									>
										<BookIcon className="size-4 text-muted-foreground mr-2" />
										{project.name} / {defaultEnvironment.name}
									</CommandItem>
								);
							})}
						</>
					</CommandGroup>
					<CommandSeparator />
					<CommandGroup heading={"Services"}>
						<>
							{data?.map((project) => {
								const applications: SearchServices[] =
									extractAllServicesFromProject(project);
								return applications.map((application) => (
									<CommandItem
										key={application.id}
										onSelect={() => {
											navigate({
												to: `/dashboard/project/${project.projectId}/environment/${application.environmentId}/services/${application.type}/${application.id}`,
											});
											setOpen(false);
										}}
									>
										{application.type === "postgres" && (
											<PostgresqlIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "redis" && (
											<RedisIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "mariadb" && (
											<MariadbIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "mongo" && (
											<MongodbIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "mysql" && (
											<MysqlIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "application" && (
											<GlobeIcon className="h-6 w-6 mr-2" />
										)}
										{application.type === "compose" && (
											<CircuitBoard className="h-6 w-6 mr-2" />
										)}
										<span className="grow">
											{project.name} / {application.environmentName} /{" "}
											{application.name}{" "}
											<div style={{ display: "none" }}>{application.id}</div>
										</span>
										<div>
											<StatusTooltip status={application.status} />
										</div>
									</CommandItem>
								));
							})}
						</>
					</CommandGroup>
					<CommandSeparator />
					<CommandGroup heading="Go to">
						{goToLinks.map((link) => (
							<CommandItem
								key={`${link.title}-${link.url}`}
								value={`${link.title} ${link.keywords?.join(" ") ?? ""}`}
								onSelect={() =>
									run(() => navigate({ to: link.url, search: link.search }))
								}
							>
								<link.icon className="size-4 text-muted-foreground mr-2" />
								{link.title}
							</CommandItem>
						))}
					</CommandGroup>
					<CommandSeparator />
					<CommandGroup heading="Actions">
						{permissions?.project.create && (
							<CommandItem
								value="New project create"
								onSelect={() =>
									run(() => navigate({ to: "/dashboard/projects" }))
								}
							>
								<Plus className="size-4 text-muted-foreground mr-2" />
								New project
							</CommandItem>
						)}
						{canSeeServers && (
							<CommandItem
								value="Add server remote"
								onSelect={() =>
									run(() => navigate({ to: "/dashboard/servers" }))
								}
							>
								<Plus className="size-4 text-muted-foreground mr-2" />
								Add server
							</CommandItem>
						)}
						<CommandItem
							value="Toggle theme dark light mode"
							onSelect={() =>
								run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))
							}
						>
							<SunMoon className="size-4 text-muted-foreground mr-2" />
							Toggle theme
						</CommandItem>
					</CommandGroup>
				</CommandList>
			</CommandDialog>
		</div>
	);
};
