import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { ShowDeploymentsTable } from "./show-deployments-table";
import { ShowQueueTable } from "./show-queue-table";

export type DeploymentsView = "all" | "queue";

export function DeploymentsPage({ view }: { view: DeploymentsView }) {
	const navigate = useNavigate();
	const [globalFilter, setGlobalFilter] = useState("");
	const [statusFilter, setStatusFilter] = useState("all");
	const [typeFilter, setTypeFilter] = useState("all");

	const setView = (value: string) => {
		navigate({
			to: "/dashboard/deployments",
			search: value === "queue" ? { tab: "queue" } : {},
			replace: true,
		});
	};

	return (
		<div className="flex min-w-0 flex-col gap-4">
			<div className="flex flex-col gap-1">
				<h1 className="text-2xl font-semibold tracking-tight">Deployments</h1>
				<p className="text-sm text-muted-foreground">
					Every application and compose deployment, and the build queue on each
					server.
				</p>
			</div>
			<Tabs value={view} onValueChange={setView} className="min-w-0">
				<div className="flex flex-col gap-3 lg:flex-row lg:items-center">
					<TabsList className="self-start">
						<TabsTrigger value="all">All deployments</TabsTrigger>
						<TabsTrigger value="queue">Queue</TabsTrigger>
					</TabsList>
					{view === "all" && (
						<div className="flex flex-wrap items-center gap-2 lg:ml-auto lg:flex-nowrap">
							<Input
								placeholder="Search service, project, server…"
								aria-label="Search deployments"
								value={globalFilter}
								onChange={(e) => setGlobalFilter(e.target.value)}
								className="min-w-0 flex-1 basis-full sm:basis-64 lg:w-72 lg:flex-none"
							/>
							<Select value={statusFilter} onValueChange={setStatusFilter}>
								<SelectTrigger className="w-36" aria-label="Status">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All statuses</SelectItem>
									<SelectItem value="running">Building</SelectItem>
									<SelectItem value="done">Done</SelectItem>
									<SelectItem value="error">Failed</SelectItem>
									<SelectItem value="cancelled">Cancelled</SelectItem>
								</SelectContent>
							</Select>
							<Select value={typeFilter} onValueChange={setTypeFilter}>
								<SelectTrigger className="w-36" aria-label="Type">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All types</SelectItem>
									<SelectItem value="application">Application</SelectItem>
									<SelectItem value="compose">Compose</SelectItem>
								</SelectContent>
							</Select>
						</div>
					)}
				</div>
				<TabsContent value="all" className="mt-2 min-w-0">
					<ShowDeploymentsTable
						globalFilter={globalFilter}
						statusFilter={statusFilter}
						typeFilter={typeFilter}
					/>
				</TabsContent>
				<TabsContent value="queue" className="mt-2">
					<ShowQueueTable />
				</TabsContent>
			</Tabs>
		</div>
	);
}
