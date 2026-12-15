"use client";

import { Link } from "@tanstack/react-router";
import {
	type Column,
	getCoreRowModel,
	getPaginationRowModel,
	getSortedRowModel,
	type PaginationState,
	type SortingState,
	useReactTable,
} from "@tanstack/react-table";
import {
	ArrowUpDown,
	ChevronLeft,
	ChevronRight,
	CircuitBoard,
	ExternalLink,
	GlobeIcon,
	Loader2,
	ScrollText,
	Server,
	SquareStack,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
	type ResponsiveColumnMeta,
	ResponsiveTable,
} from "~/components/shared/responsive-table";
import { StatusBadge } from "~/components/shared/status-badge";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { getDeploymentState } from "~/lib/deployment-state";
import { api } from "~/utils/api";
import { type CentralizedDeployment, getServiceInfo } from "./deployment-info";

type DeploymentRow = CentralizedDeployment;

const META_SERVICE: ResponsiveColumnMeta = { cardTitle: true };
const META_PROJECT: ResponsiveColumnMeta = {
	priority: 3,
	className: "hidden xl:table-cell",
};
const META_ENVIRONMENT: ResponsiveColumnMeta = {
	className: "hidden xl:table-cell",
};
const META_SERVER: ResponsiveColumnMeta = {
	priority: 4,
	className: "hidden lg:table-cell",
};
const META_TITLE: ResponsiveColumnMeta = { className: "hidden lg:table-cell" };
const META_STATUS: ResponsiveColumnMeta = { priority: 1 };
const META_CREATED: ResponsiveColumnMeta = { priority: 2 };

function SortHeader({
	column,
	title,
}: {
	column: Column<DeploymentRow, unknown>;
	title: string;
}) {
	return (
		<Button
			variant="ghost"
			className="-ml-3 h-8"
			onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
		>
			{title}
			<ArrowUpDown className="ml-2 size-4" aria-hidden />
		</Button>
	);
}

interface ShowDeploymentsTableProps {
	globalFilter: string;
	statusFilter: string;
	typeFilter: string;
}

export function ShowDeploymentsTable({
	globalFilter,
	statusFilter,
	typeFilter,
}: ShowDeploymentsTableProps) {
	const [sorting, setSorting] = useState<SortingState>([
		{ id: "createdAt", desc: true },
	]);

	const [pagination, setPagination] = useState<PaginationState>({
		pageIndex: 0,
		pageSize: 50,
	});

	const { data: deploymentsList, isLoading } =
		api.deployment.allCentralized.useQuery(undefined, {
			refetchInterval: 5000,
		});

	const filteredData = useMemo(() => {
		if (!deploymentsList) return [];
		let list = deploymentsList;
		if (statusFilter !== "all") {
			list = list.filter((d) => d.status === statusFilter);
		}
		if (typeFilter === "application") {
			list = list.filter((d) => d.applicationId != null);
		} else if (typeFilter === "compose") {
			list = list.filter((d) => d.composeId != null);
		}
		if (globalFilter.trim()) {
			const q = globalFilter.toLowerCase();
			list = list.filter((d) => {
				const info = getServiceInfo(d);
				const serverName =
					d.server?.name ??
					d.application?.server?.name ??
					d.compose?.server?.name ??
					"";
				const buildServerName =
					d.buildServer?.name ?? d.application?.buildServer?.name ?? "";
				if (!info) return false;
				return (
					info.name.toLowerCase().includes(q) ||
					info.projectName.toLowerCase().includes(q) ||
					info.environmentName.toLowerCase().includes(q) ||
					(d.title?.toLowerCase().includes(q) ?? false) ||
					serverName.toLowerCase().includes(q) ||
					buildServerName.toLowerCase().includes(q)
				);
			});
		}
		return list;
	}, [deploymentsList, statusFilter, typeFilter, globalFilter]);

	const columns = useMemo(
		() => [
			{
				id: "serviceName",
				accessorFn: (row: DeploymentRow) => getServiceInfo(row)?.name ?? "",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Service" />
				),
				meta: META_SERVICE,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					const info = getServiceInfo(row.original);
					if (!info) return <span className="text-muted-foreground">—</span>;
					return (
						<div className="flex items-center gap-2">
							{info.icon ? (
								<img
									src={info.icon}
									alt={info.name}
									className="size-4 object-contain shrink-0"
								/>
							) : info.type === "Application" ? (
								<GlobeIcon className="size-4 text-muted-foreground shrink-0" />
							) : (
								<CircuitBoard className="size-4 text-muted-foreground shrink-0" />
							)}
							<div className="flex flex-col min-w-0">
								<span className="font-medium truncate">{info.name}</span>
								<Badge variant="outline" className="w-fit text-[10px]">
									{info.type}
								</Badge>
							</div>
						</div>
					);
				},
			},
			{
				id: "projectName",
				accessorFn: (row: DeploymentRow) =>
					getServiceInfo(row)?.projectName ?? "",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Project" />
				),
				meta: META_PROJECT,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					const info = getServiceInfo(row.original);
					return (
						<span className="text-muted-foreground">
							{info?.projectName ?? "—"}
						</span>
					);
				},
			},
			{
				id: "environmentName",
				accessorFn: (row: DeploymentRow) =>
					getServiceInfo(row)?.environmentName ?? "",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Environment" />
				),
				meta: META_ENVIRONMENT,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					const info = getServiceInfo(row.original);
					return (
						<span className="text-muted-foreground">
							{info?.environmentName ?? "—"}
						</span>
					);
				},
			},
			{
				id: "serverName",
				accessorFn: (row: DeploymentRow) =>
					row.server?.name ??
					row.application?.server?.name ??
					row.compose?.server?.name ??
					"",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Server" />
				),
				meta: META_SERVER,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					const d = row.original;
					const serverName =
						d.server?.name ??
						d.application?.server?.name ??
						d.compose?.server?.name ??
						null;
					const serverType =
						d.server?.serverType ??
						d.application?.server?.serverType ??
						d.compose?.server?.serverType ??
						null;
					const buildServerName =
						d.buildServer?.name ?? d.application?.buildServer?.name ?? null;
					const buildServerType =
						d.buildServer?.serverType ??
						d.application?.buildServer?.serverType ??
						null;
					const showBuild =
						buildServerName != null && buildServerName !== serverName;
					if (!serverName && !showBuild) {
						return <span className="text-muted-foreground">—</span>;
					}
					return (
						<div className="flex flex-col gap-0.5 text-sm">
							{serverName && (
								<div className="flex items-center gap-1.5 flex-wrap">
									<Server className="size-3.5 text-muted-foreground shrink-0" />
									<span className="truncate">{serverName}</span>
									{serverType && (
										<Badge
											variant="outline"
											className="text-[10px] font-normal"
										>
											{serverType}
										</Badge>
									)}
								</div>
							)}
							{showBuild && buildServerName && (
								<div className="flex items-center gap-1.5 text-muted-foreground flex-wrap">
									<span className="text-[10px]">Build:</span>
									<span className="truncate text-xs">{buildServerName}</span>
									{buildServerType && (
										<Badge
											variant="outline"
											className="text-[10px] font-normal"
										>
											{buildServerType}
										</Badge>
									)}
								</div>
							)}
						</div>
					);
				},
			},
			{
				accessorKey: "title",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Title" />
				),
				meta: META_TITLE,
				cell: ({ row }: { row: { original: DeploymentRow } }) => (
					<span className="text-sm truncate max-w-[200px] block">
						{row.original.title || "—"}
					</span>
				),
			},
			{
				accessorKey: "status",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Status" />
				),
				meta: META_STATUS,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					return <StatusBadge status={getDeploymentState(row.original)} />;
				},
			},
			{
				accessorKey: "createdAt",
				header: ({ column }: { column: Column<DeploymentRow, unknown> }) => (
					<SortHeader column={column} title="Created" />
				),
				meta: META_CREATED,
				cell: ({ row }: { row: { original: DeploymentRow } }) => (
					<span className="text-muted-foreground text-sm whitespace-nowrap">
						{row.original.createdAt
							? new Date(row.original.createdAt).toLocaleString()
							: "—"}
					</span>
				),
			},
			{
				header: "",
				id: "actions",
				enableSorting: false,
				cell: ({ row }: { row: { original: DeploymentRow } }) => {
					const info = getServiceInfo(row.original);
					return (
						<div className="flex items-center justify-end gap-1">
							<Button variant="outline" size="sm" asChild>
								<Link
									to="/dashboard/deployments/$deploymentId"
									params={{ deploymentId: row.original.deploymentId }}
								>
									<ScrollText aria-hidden />
									Log
								</Link>
							</Button>
							{info && (
								<Button
									variant="ghost"
									size="sm"
									asChild
									className="max-sm:hidden"
								>
									<Link {...info.link}>
										<ExternalLink aria-hidden />
										Service
									</Link>
								</Button>
							)}
						</div>
					);
				},
			},
		],
		[],
	);

	const table = useReactTable({
		data: filteredData,
		columns,
		state: {
			sorting,
			pagination,
		},
		onSortingChange: setSorting,
		onPaginationChange: setPagination,
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
	});

	return (
		<div className="px-0">
			{isLoading ? (
				<div className="flex gap-4 w-full items-center justify-center min-h-[45vh] text-muted-foreground">
					<Loader2 className="size-4 animate-spin" />
					<span>Loading deployments...</span>
				</div>
			) : (
				<>
					<ResponsiveTable
						table={table}
						emptyMessage={
							<span className="flex flex-col items-center gap-2 py-10">
								<SquareStack className="size-8" aria-hidden />
								<span className="font-medium">No deployments found</span>
								<span className="text-sm">
									Deployments from applications and compose will appear here.
								</span>
							</span>
						}
					/>
					<div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
						<div className="flex items-center gap-2 flex-wrap">
							<span className="text-sm text-muted-foreground whitespace-nowrap">
								Rows per page
							</span>
							<Select
								value={String(pagination.pageSize)}
								onValueChange={(value) => {
									setPagination((p) => ({
										...p,
										pageSize: Number(value),
										pageIndex: 0,
									}));
								}}
							>
								<SelectTrigger className="h-8 w-[70px]">
									<SelectValue />
								</SelectTrigger>
								<SelectContent side="top">
									{[10, 25, 50, 100].map((size) => (
										<SelectItem key={size} value={String(size)}>
											{size}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<span className="text-sm text-muted-foreground whitespace-nowrap">
								Showing{" "}
								{filteredData.length === 0
									? 0
									: pagination.pageIndex * pagination.pageSize + 1}{" "}
								to{" "}
								{Math.min(
									(pagination.pageIndex + 1) * pagination.pageSize,
									filteredData.length,
								)}{" "}
								of {filteredData.length} entries
							</span>
						</div>
						<div className="flex items-center gap-2">
							<Button
								variant="outline"
								size="sm"
								className="h-8"
								onClick={() => table.previousPage()}
								disabled={!table.getCanPreviousPage()}
							>
								<ChevronLeft className="size-4" />
								Previous
							</Button>
							<Button
								variant="outline"
								size="sm"
								className="h-8"
								onClick={() => table.nextPage()}
								disabled={!table.getCanNextPage()}
							>
								Next
								<ChevronRight className="size-4" />
							</Button>
						</div>
					</div>
				</>
			)}
		</div>
	);
}
