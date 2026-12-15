import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AlertBlock } from "~/components/shared/alert-block";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { api } from "~/utils/api";

interface Props {
	rootDomainId: string;
	domain: string;
}

export const DeleteRootDomain = ({ rootDomainId, domain }: Props) => {
	const [open, setOpen] = useState(false);
	const [conflict, setConflict] = useState<string | null>(null);
	const utils = api.useUtils();
	const { mutateAsync, isPending } = api.rootDomain.delete.useMutation();
	const { data: usage, isFetching: isLoadingUsage } =
		api.rootDomain.usage.useQuery(
			{ rootDomainId },
			{ enabled: open && !!conflict },
		);

	const onOpenChange = (value: boolean) => {
		setOpen(value);
		if (!value) setConflict(null);
	};

	const onDelete = async () => {
		await mutateAsync({ rootDomainId })
			.then(async () => {
				toast.success("Domain deleted");
				await utils.rootDomain.all.invalidate();
				onOpenChange(false);
			})
			.catch((err) => {
				if (err?.data?.code === "CONFLICT") {
					setConflict(err.message);
					return;
				}
				toast.error(err?.message ?? "Error deleting the domain");
			});
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className="group hover:bg-destructive/10"
					title="Delete"
				>
					<Trash2 className="size-4 text-primary group-hover:text-destructive" />
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Delete {domain}</DialogTitle>
					<DialogDescription>
						A domain that services still use cannot be deleted.
					</DialogDescription>
				</DialogHeader>

				{conflict ? (
					<div className="flex flex-col gap-3">
						<AlertBlock type="error">{conflict}</AlertBlock>
						<span className="text-sm font-medium">
							Remove or change these domains first:
						</span>
						{isLoadingUsage ? (
							<span className="text-sm text-muted-foreground">Loading...</span>
						) : (
							<div className="flex flex-col gap-1 max-h-64 overflow-y-auto rounded-lg border p-2">
								{usage?.map((item) => (
									<div
										key={item.domainId}
										className="flex items-center justify-between gap-2 text-sm"
									>
										<span className="font-mono break-all">{item.host}</span>
										<Badge variant="outline" className="capitalize">
											{item.domainType ?? "application"}
										</Badge>
									</div>
								))}
							</div>
						)}
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						Are you sure you want to delete <strong>{domain}</strong>?
					</p>
				)}

				<DialogFooter>
					<Button variant="secondary" onClick={() => onOpenChange(false)}>
						{conflict ? "Close" : "Cancel"}
					</Button>
					{!conflict && (
						<Button
							variant="destructive"
							isLoading={isPending}
							onClick={onDelete}
						>
							Delete
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};
