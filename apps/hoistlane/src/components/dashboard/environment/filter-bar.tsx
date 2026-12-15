import { Check, ChevronsUpDown, Search, X } from "lucide-react";
import { useState } from "react";
import { FocusShortcutInput } from "~/components/shared/focus-shortcut-input";
import { SERVICE_TYPE_OPTIONS } from "~/components/shared/service-type-icon";
import { Button } from "~/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "~/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "~/components/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";
import { LOCAL_SERVER_FILTER, SORT_OPTIONS } from "./environment-services";

interface Props {
	query: string;
	onQueryChange: (value: string) => void;
	types: string[];
	onTypesChange: (value: string[]) => void;
	serverId: string;
	onServerIdChange: (value: string) => void;
	servers: { serverId: string; serverName: string }[];
	hasLocalServices: boolean;
	sortBy: string;
	onSortByChange: (value: string) => void;
}

export function EnvironmentFilterBar({
	query,
	onQueryChange,
	types,
	onTypesChange,
	serverId,
	onServerIdChange,
	servers,
	hasLocalServices,
	sortBy,
	onSortByChange,
}: Props) {
	const [typesOpen, setTypesOpen] = useState(false);
	const showServerFilter = servers.length > 0 || hasLocalServices;

	return (
		<div className="flex min-w-0 flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
			<div className="relative min-w-0 md:flex-1 md:basis-64">
				<FocusShortcutInput
					placeholder="Filter services…"
					aria-label="Filter services"
					value={query}
					onChange={(e) => onQueryChange(e.target.value)}
					className="pr-10"
				/>
				<Search
					aria-hidden
					className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
				/>
			</div>
			<div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
				<Popover open={typesOpen} onOpenChange={setTypesOpen}>
					<PopoverTrigger asChild>
						<Button
							variant="outline"
							aria-expanded={typesOpen}
							className="justify-between sm:w-44"
						>
							{types.length === 0 ? "All types" : `${types.length} types`}
							<ChevronsUpDown aria-hidden className="opacity-50" />
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-52 p-0" align="start">
						<Command>
							<CommandInput placeholder="Search type…" />
							<CommandList>
								<CommandEmpty>No type found.</CommandEmpty>
								<CommandGroup>
									{SERVICE_TYPE_OPTIONS.map((type) => (
										<CommandItem
											key={type.value}
											onSelect={() =>
												onTypesChange(
													types.includes(type.value)
														? types.filter((t) => t !== type.value)
														: [...types, type.value],
												)
											}
										>
											<Check
												aria-hidden
												className={cn(
													"size-4",
													types.includes(type.value)
														? "opacity-100"
														: "opacity-0",
												)}
											/>
											{type.icon && <type.icon className="size-4" />}
											{type.label}
										</CommandItem>
									))}
									{types.length > 0 && (
										<CommandItem
											onSelect={() => {
												onTypesChange([]);
												setTypesOpen(false);
											}}
											className="border-t"
										>
											<X aria-hidden className="size-4" />
											Clear types
										</CommandItem>
									)}
								</CommandGroup>
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>
				{showServerFilter && (
					<Select value={serverId || "all"} onValueChange={onServerIdChange}>
						<SelectTrigger aria-label="Server" className="w-full sm:w-44">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All servers</SelectItem>
							{hasLocalServices && (
								<SelectItem value={LOCAL_SERVER_FILTER}>
									Hoistlane server
								</SelectItem>
							)}
							{servers.map((server) => (
								<SelectItem key={server.serverId} value={server.serverId}>
									{server.serverName}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
				<Select value={sortBy} onValueChange={onSortByChange}>
					<SelectTrigger
						aria-label="Sort"
						className="col-span-2 w-full sm:col-span-1 sm:w-48"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{SORT_OPTIONS.map((option) => (
							<SelectItem key={option.value} value={option.value}>
								{option.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</div>
	);
}
