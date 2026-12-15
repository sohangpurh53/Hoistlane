import { Ban, FolderInput, Play, Rocket, Trash2, X } from "lucide-react";
import { useState } from "react";
import { DuplicateProject } from "~/components/dashboard/project/duplicate-project";
import { AlertBlock } from "~/components/shared/alert-block";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { MobileActionBar } from "~/components/shared/mobile-action-bar";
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
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/utils/api";
import type { EnvironmentService } from "./environment-services";

export function MoveServicesDialog({
	open,
	onOpenChange,
	count,
	environmentId,
	isLoading,
	onMove,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	count: number;
	environmentId: string;
	isLoading: boolean;
	onMove: (targetEnvironmentId: string) => void;
}) {
	const [projectId, setProjectId] = useState("");
	const [targetEnvironmentId, setTargetEnvironmentId] = useState("");
	const { data: projects } = api.project.all.useQuery(undefined, {
		enabled: open,
	});
	const { data: environments } = api.environment.byProjectId.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);

	const close = (next: boolean) => {
		onOpenChange(next);
		if (!next) {
			setProjectId("");
			setTargetEnvironmentId("");
		}
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Move services</DialogTitle>
					<DialogDescription>
						Pick the project and environment to move {count} service
						{count === 1 ? "" : "s"} to.
					</DialogDescription>
				</DialogHeader>
				{projects?.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						There are no other projects. Create one first.
					</p>
				) : (
					<div className="flex flex-col gap-4">
						<div className="flex flex-col gap-2">
							<label
								htmlFor="move-target-project"
								className="text-sm font-medium"
							>
								Project
							</label>
							<Select
								value={projectId}
								onValueChange={(value) => {
									setProjectId(value);
									setTargetEnvironmentId("");
								}}
							>
								<SelectTrigger id="move-target-project">
									<SelectValue placeholder="Select a project" />
								</SelectTrigger>
								<SelectContent>
									{projects?.map((project) => (
										<SelectItem
											key={project.projectId}
											value={project.projectId}
										>
											{project.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						{projectId && (
							<div className="flex flex-col gap-2">
								<label
									htmlFor="move-target-environment"
									className="text-sm font-medium"
								>
									Environment
								</label>
								<Select
									value={targetEnvironmentId}
									onValueChange={setTargetEnvironmentId}
								>
									<SelectTrigger id="move-target-environment">
										<SelectValue placeholder="Select an environment" />
									</SelectTrigger>
									<SelectContent>
										{environments
											?.filter((env) => env.environmentId !== environmentId)
											.map((env) => (
												<SelectItem
													key={env.environmentId}
													value={env.environmentId}
												>
													{env.name}
												</SelectItem>
											))}
									</SelectContent>
								</Select>
							</div>
						)}
					</div>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)}>
						Cancel
					</Button>
					<Button
						isLoading={isLoading}
						disabled={!targetEnvironmentId}
						onClick={() => onMove(targetEnvironmentId)}
					>
						Move services
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function DeleteServicesDialog({
	open,
	onOpenChange,
	services,
	isLoading,
	onDelete,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	services: EnvironmentService[];
	isLoading: boolean;
	onDelete: (deleteVolumes: boolean) => void;
}) {
	const [deleteVolumes, setDeleteVolumes] = useState(false);
	const running = services.filter((service) => service.status === "running");
	const composeCount = services.filter((s) => s.type === "compose").length;

	const close = (next: boolean) => {
		onOpenChange(next);
		if (!next) setDeleteVolumes(false);
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Delete services</DialogTitle>
					<DialogDescription>
						Delete {services.length} service{services.length === 1 ? "" : "s"}?
						This can't be undone.
					</DialogDescription>
				</DialogHeader>
				<ul className="flex max-h-40 flex-col gap-2 overflow-y-auto text-sm">
					{services.map((service) => (
						<li key={service.id} className="flex items-center gap-2">
							<span className="rounded bg-secondary px-2 py-0.5 text-xs">
								{service.type}
							</span>
							{service.name}
						</li>
					))}
				</ul>
				{running.length > 0 && (
					<AlertBlock type="warning">
						Stop these first: {running.map((s) => s.name).join(", ")}
					</AlertBlock>
				)}
				{composeCount > 0 && (
					<div className="flex items-center gap-2">
						<Checkbox
							id="bulk-delete-volumes"
							checked={deleteVolumes}
							onCheckedChange={(checked) => setDeleteVolumes(checked === true)}
						/>
						<label
							htmlFor="bulk-delete-volumes"
							className="text-sm font-medium"
						>
							Also delete volumes of {composeCount} compose service
							{composeCount === 1 ? "" : "s"}
						</label>
					</div>
				)}
				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						disabled={isLoading || running.length > 0}
						onClick={() => {
							onDelete(deleteVolumes);
							close(false);
						}}
					>
						Delete services
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

type BulkAction = "deploy" | "start" | "stop";

const BULK_CONFIRM: Record<
	BulkAction,
	{ title: (n: number) => string; description: string }
> = {
	deploy: {
		title: (n) => `Deploy ${n} service${n === 1 ? "" : "s"}?`,
		description: "Each one is queued for a fresh deployment.",
	},
	start: {
		title: (n) => `Start ${n} service${n === 1 ? "" : "s"}?`,
		description: "Starts them from their last successful build.",
	},
	stop: {
		title: (n) => `Stop ${n} service${n === 1 ? "" : "s"}?`,
		description: "They stop serving traffic until started again.",
	},
};

/** Sticky bar shown while services are selected, so actions stay in reach on phones. */
export function BulkActionBar({
	selected,
	allServices,
	environmentId,
	isLoading,
	canDelete,
	canCreate,
	onRun,
	onMove,
	onDelete,
	onClear,
}: {
	selected: EnvironmentService[];
	allServices: EnvironmentService[];
	environmentId: string;
	isLoading: boolean;
	canDelete: boolean;
	canCreate: boolean;
	onRun: (action: BulkAction) => void;
	onMove: (targetEnvironmentId: string) => void;
	onDelete: (deleteVolumes: boolean) => void;
	onClear: () => void;
}) {
	const [pending, setPending] = useState<BulkAction | null>(null);
	const [moveOpen, setMoveOpen] = useState(false);
	const [deleteOpen, setDeleteOpen] = useState(false);
	const count = selected.length;
	if (count === 0) return null;

	return (
		<MobileActionBar alwaysSticky className="md:left-auto md:pl-6">
			<span className="mr-auto text-sm font-medium" aria-live="polite">
				{count} selected
			</span>
			<Button isLoading={isLoading} onClick={() => setPending("deploy")}>
				<Rocket aria-hidden />
				Deploy
			</Button>
			<Button
				variant="outline"
				className="max-sm:hidden"
				onClick={() => setPending("start")}
			>
				<Play aria-hidden />
				Start
			</Button>
			<Button
				variant="outline"
				className="max-sm:hidden"
				onClick={() => setPending("stop")}
			>
				<Ban aria-hidden />
				Stop
			</Button>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant="outline">More</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-44">
					<DropdownMenuItem
						className="sm:hidden"
						onSelect={() => setPending("start")}
					>
						<Play aria-hidden />
						Start
					</DropdownMenuItem>
					<DropdownMenuItem
						className="sm:hidden"
						onSelect={() => setPending("stop")}
					>
						<Ban aria-hidden />
						Stop
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => setMoveOpen(true)}>
						<FolderInput aria-hidden />
						Move…
					</DropdownMenuItem>
					{canDelete && (
						<DropdownMenuItem
							variant="destructive"
							onSelect={() => setDeleteOpen(true)}
						>
							<Trash2 aria-hidden />
							Delete…
						</DropdownMenuItem>
					)}
				</DropdownMenuContent>
			</DropdownMenu>
			{canCreate && (
				<div className="max-sm:hidden">
					<DuplicateProject
						environmentId={environmentId}
						services={allServices}
						selectedServiceIds={selected.map((s) => s.id)}
					/>
				</div>
			)}
			<Button
				variant="ghost"
				size="icon"
				aria-label="Clear selection"
				onClick={onClear}
			>
				<X aria-hidden />
			</Button>

			<ConfirmDialog
				open={!!pending}
				onOpenChange={(open) => !open && setPending(null)}
				level={pending === "stop" ? "medium" : "low"}
				title={pending ? BULK_CONFIRM[pending].title(count) : ""}
				description={pending ? BULK_CONFIRM[pending].description : undefined}
				confirmLabel={
					pending ? pending[0]?.toUpperCase() + pending.slice(1) : ""
				}
				onConfirm={() => {
					if (pending) onRun(pending);
				}}
			/>
			<MoveServicesDialog
				open={moveOpen}
				onOpenChange={setMoveOpen}
				count={count}
				environmentId={environmentId}
				isLoading={isLoading}
				onMove={(target) => {
					onMove(target);
					setMoveOpen(false);
				}}
			/>
			<DeleteServicesDialog
				open={deleteOpen}
				onOpenChange={setDeleteOpen}
				services={selected}
				isLoading={isLoading}
				onDelete={onDelete}
			/>
		</MobileActionBar>
	);
}
