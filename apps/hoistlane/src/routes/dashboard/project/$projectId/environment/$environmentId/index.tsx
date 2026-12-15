import { createFileRoute, redirect } from "@tanstack/react-router";
import { FolderInput, PlusIcon, Search, SquareTerminal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BulkActionBar } from "~/components/dashboard/environment/bulk-actions";
import {
	type EnvironmentService,
	extractServicesFromEnvironment,
	filterServices,
	sortServices,
} from "~/components/dashboard/environment/environment-services";
import { EnvironmentFilterBar } from "~/components/dashboard/environment/filter-bar";
import {
	EnvironmentServiceCard,
	type ServiceQuickAction,
} from "~/components/dashboard/environment/service-card";
import { AddAiAssistant } from "~/components/dashboard/project/add-ai-assistant";
import { AddApplication } from "~/components/dashboard/project/add-application";
import { AddCompose } from "~/components/dashboard/project/add-compose";
import { AddDatabase } from "~/components/dashboard/project/add-database";
import { AddImport } from "~/components/dashboard/project/add-import";
import { AddTemplate } from "~/components/dashboard/project/add-template";
import { AdvancedEnvironmentSelector } from "~/components/dashboard/project/advanced-environment-selector";
import { EnvironmentVariables } from "~/components/dashboard/project/environment-variables";
import { ProjectEnvironment } from "~/components/dashboard/projects/project-environment";
import { AdvanceBreadcrumb } from "~/components/shared/advance-breadcrumb";
import { EmptyState } from "~/components/shared/empty-state";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { pageTitle } from "~/lib/head";
import { api } from "~/utils/api";
import { useServiceActions } from "~/utils/hooks/use-service-actions";

export const Route = createFileRoute(
	"/dashboard/project/$projectId/environment/$environmentId/",
)({
	loader: async ({ context, params }) => {
		const project = await context.trpc.project.one
			.fetch({ projectId: params.projectId })
			.catch(() => null);
		if (!project) {
			throw redirect({ to: "/" });
		}
		const environment = await context.trpc.environment.one
			.fetch({ environmentId: params.environmentId })
			.catch(() => null);
		if (!environment) {
			const accessibleEnvironments = await context.trpc.environment.byProjectId
				.fetch({ projectId: params.projectId })
				.catch(() => null);
			if (!accessibleEnvironments) {
				throw redirect({ to: "/" });
			}
			const targetEnv =
				accessibleEnvironments.find((env) => env.isDefault) ||
				accessibleEnvironments[0];
			if (targetEnv) {
				throw redirect({
					to: "/dashboard/project/$projectId/environment/$environmentId",
					params: {
						projectId: params.projectId,
						environmentId: targetEnv.environmentId,
					},
				});
			}
			throw redirect({ to: "/dashboard/home" });
		}
		const environments = await context.trpc.environment.byProjectId
			.fetch({ projectId: params.projectId })
			.catch(() => null);
		if (!environments) {
			throw redirect({ to: "/" });
		}
		return { name: environment.name, projectName: project.name };
	},
	head: ({ matches, loaderData }) =>
		pageTitle(
			matches,
			`Environment: ${loaderData?.name} | ${loaderData?.projectName}`,
		),
	component: EnvironmentPage,
});

const SORT_STORAGE_KEY = "servicesSort";

function readSort(): string {
	try {
		return localStorage.getItem(SORT_STORAGE_KEY) || "lastDeploy-desc";
	} catch {
		return "lastDeploy-desc";
	}
}

const ACTION_LABELS: Record<
	ServiceQuickAction,
	{ loading: string; done: string; error: string }
> = {
	start: { loading: "Starting", done: "started", error: "starting" },
	stop: { loading: "Stopping", done: "stopped", error: "stopping" },
	deploy: {
		loading: "Deploying",
		done: "queued for deployment",
		error: "deploying",
	},
};

function errorText(error: unknown) {
	return error instanceof Error ? error.message : "Unknown error";
}

function EnvironmentPage() {
	const utils = api.useUtils();
	const { projectId, environmentId } = Route.useParams();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const {
		data: projectData,
		isLoading,
		refetch,
	} = api.project.one.useQuery({
		projectId,
	});
	const { data: currentEnvironment } = api.environment.one.useQuery({
		environmentId,
	});
	const { runServiceAction } = useServiceActions();

	const [sortBy, setSortBy] = useState(readSort);
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
	const [selectedServerId, setSelectedServerId] = useState("all");
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [isBulkLoading, setIsBulkLoading] = useState(false);
	const [serviceToDelete, setServiceToDelete] =
		useState<EnvironmentService | null>(null);
	const [deleteVolumes, setDeleteVolumes] = useState(false);

	useEffect(() => {
		try {
			localStorage.setItem(SORT_STORAGE_KEY, sortBy);
		} catch {}
	}, [sortBy]);

	const services = useMemo(
		() => extractServicesFromEnvironment(currentEnvironment),
		[currentEnvironment],
	);
	const servers = useMemo(() => {
		const map = new Map<string, { serverId: string; serverName: string }>();
		for (const service of services) {
			if (service.serverId && service.serverName) {
				map.set(service.serverId, {
					serverId: service.serverId,
					serverName: service.serverName,
				});
			}
		}
		return [...map.values()];
	}, [services]);
	const hasLocalServices = services.some((service) => !service.serverId);
	const filteredServices = useMemo(
		() =>
			sortServices(
				filterServices(services, {
					query: searchQuery,
					types: selectedTypes,
					serverId: selectedServerId,
				}),
				sortBy,
			),
		[services, searchQuery, selectedTypes, selectedServerId, sortBy],
	);
	const selected = filteredServices.filter((s) => selectedIds.includes(s.id));

	const toggleSelect = (id: string) =>
		setSelectedIds((prev) =>
			prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
		);
	const toggleSelectAll = () =>
		setSelectedIds(
			selected.length === filteredServices.length
				? []
				: filteredServices.map((s) => s.id),
		);

	const runBulk = async (
		label: string,
		run: (service: EnvironmentService) => Promise<unknown>,
	) => {
		setIsBulkLoading(true);
		let done = 0;
		for (const service of selected) {
			try {
				await run(service);
				done++;
			} catch (error) {
				toast.error(`${service.name}: ${errorText(error)}`);
			}
		}
		if (done > 0) {
			toast.success(`${done} service${done === 1 ? "" : "s"} ${label}`);
			await utils.environment.one.invalidate({ environmentId });
			refetch();
		}
		setSelectedIds([]);
		setIsBulkLoading(false);
	};

	const runQuickAction = (
		service: EnvironmentService,
		action: ServiceQuickAction,
	) => {
		const labels = ACTION_LABELS[action];
		toast.promise(
			(async () => {
				await runServiceAction(action, service);
			})(),
			{
				loading: `${labels.loading} ${service.name}…`,
				success: () => {
					utils.environment.one.invalidate({ environmentId });
					return `${service.name} ${labels.done}`;
				},
				error: (error) =>
					`Error ${labels.error} ${service.name}: ${errorText(error)}`,
			},
		);
	};

	const closeDelete = () => {
		setServiceToDelete(null);
		setDeleteVolumes(false);
	};

	const deleteOne = (service: EnvironmentService) => {
		toast.promise(
			(async () => {
				await runServiceAction("delete", service, { deleteVolumes });
			})(),
			{
				loading: `Deleting ${service.name}…`,
				success: () => {
					utils.environment.one.invalidate({ environmentId });
					return `${service.name} deleted`;
				},
				error: (error) => `Error deleting ${service.name}: ${errorText(error)}`,
			},
		);
		closeDelete();
	};

	if (isLoading) {
		return (
			<div
				className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground"
				aria-busy="true"
			>
				Loading…
			</div>
		);
	}

	if (!currentEnvironment) {
		return (
			<EmptyState
				icon={FolderInput}
				title="Environment not found"
				description="It may have been deleted, or you don't have access to it."
			/>
		);
	}

	return (
		<div className="flex min-w-0 flex-col gap-6 pb-10">
			<AdvanceBreadcrumb />
			<header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
				<div className="flex min-w-0 flex-col gap-1">
					<div className="flex min-w-0 flex-wrap items-center gap-2">
						<h1
							className="min-w-0 truncate text-xl font-semibold tracking-tight"
							title={currentEnvironment.project.name}
						>
							{currentEnvironment.project.name}
						</h1>
						<AdvancedEnvironmentSelector
							projectId={projectId}
							currentEnvironmentId={environmentId}
						/>
					</div>
					{currentEnvironment.description && (
						<p className="text-sm text-muted-foreground">
							{currentEnvironment.description}
						</p>
					)}
				</div>
				<div className="flex flex-wrap gap-2">
					<EnvironmentVariables environmentId={environmentId}>
						<Button variant="outline">
							<SquareTerminal aria-hidden />
							Env vars
						</Button>
					</EnvironmentVariables>
					<ProjectEnvironment projectId={projectId}>
						<Button variant="outline">Project env</Button>
					</ProjectEnvironment>
					{permissions?.service.create && (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button>
									<PlusIcon aria-hidden />
									New service
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent className="w-[200px] space-y-2" align="end">
								<DropdownMenuLabel className="text-sm font-normal">
									Add
								</DropdownMenuLabel>
								<DropdownMenuSeparator />
								<AddApplication
									projectName={projectData?.name}
									environmentId={environmentId}
								/>
								<AddDatabase
									projectName={projectData?.name}
									environmentId={environmentId}
								/>
								<AddCompose
									projectName={projectData?.name}
									environmentId={environmentId}
								/>
								<AddTemplate environmentId={environmentId} />
								<AddAiAssistant
									projectName={projectData?.name}
									environmentId={environmentId}
								/>
								<AddImport
									projectName={projectData?.name}
									environmentId={environmentId}
								/>
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</div>
			</header>

			{services.length === 0 ? (
				<EmptyState
					icon={FolderInput}
					title="No services yet"
					description="Add an app, a database or a compose stack with New service."
				/>
			) : (
				<>
					<div className="flex flex-col gap-3">
						<EnvironmentFilterBar
							query={searchQuery}
							onQueryChange={setSearchQuery}
							types={selectedTypes}
							onTypesChange={setSelectedTypes}
							serverId={selectedServerId}
							onServerIdChange={setSelectedServerId}
							servers={servers}
							hasLocalServices={hasLocalServices}
							sortBy={sortBy}
							onSortByChange={setSortBy}
						/>
						<div className="flex items-center gap-2 text-sm">
							<Checkbox
								id="select-all-services"
								checked={
									selected.length === 0
										? false
										: selected.length === filteredServices.length
											? true
											: "indeterminate"
								}
								onCheckedChange={toggleSelectAll}
							/>
							<label htmlFor="select-all-services">
								Select all
								{selected.length > 0 &&
									` (${selected.length}/${filteredServices.length})`}
							</label>
						</div>
					</div>
					{filteredServices.length === 0 ? (
						<EmptyState
							icon={Search}
							title="No services match"
							description="Try a different search or clear the filters."
						/>
					) : (
						<ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
							{filteredServices.map((service) => (
								<EnvironmentServiceCard
									key={service.id}
									service={service}
									href={`/dashboard/project/${projectId}/environment/${environmentId}/services/${service.type}/${service.id}`}
									selected={selectedIds.includes(service.id)}
									onToggleSelect={() => toggleSelect(service.id)}
									onAction={(action) => runQuickAction(service, action)}
									onDelete={() => setServiceToDelete(service)}
									canDelete={!!permissions?.service.delete}
								/>
							))}
						</ul>
					)}
				</>
			)}

			<BulkActionBar
				selected={selected}
				allServices={services}
				environmentId={environmentId}
				isLoading={isBulkLoading}
				canDelete={!!permissions?.service.delete}
				canCreate={!!permissions?.service.create}
				onRun={(action) =>
					runBulk(ACTION_LABELS[action].done, (service) =>
						runServiceAction(action, service),
					)
				}
				onMove={(targetEnvironmentId) =>
					runBulk("moved", (service) =>
						runServiceAction("move", service, { targetEnvironmentId }),
					)
				}
				onDelete={(withVolumes) =>
					runBulk("deleted", (service) =>
						runServiceAction("delete", service, {
							deleteVolumes: withVolumes,
						}),
					)
				}
				onClear={() => setSelectedIds([])}
			/>

			<Dialog
				open={!!serviceToDelete}
				onOpenChange={(open) => !open && closeDelete()}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Delete service</DialogTitle>
						<DialogDescription>
							Delete{" "}
							<span className="font-semibold">{serviceToDelete?.name}</span>?
							This can't be undone.
						</DialogDescription>
					</DialogHeader>
					{serviceToDelete?.type === "compose" && (
						<div className="flex items-center gap-2">
							<Checkbox
								id="delete-service-volumes"
								checked={deleteVolumes}
								onCheckedChange={(checked) =>
									setDeleteVolumes(checked === true)
								}
							/>
							<label
								htmlFor="delete-service-volumes"
								className="text-sm font-medium"
							>
								Also delete this compose's volumes
							</label>
						</div>
					)}
					<DialogFooter>
						<Button variant="outline" onClick={closeDelete}>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={() => serviceToDelete && deleteOne(serviceToDelete)}
						>
							Delete
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
