import { useId, useState } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

export type ConfirmLevel = "low" | "medium" | "high";

interface Props {
	/** low: stop/cancel. medium: deletes something recoverable. high: type the name to confirm. */
	level?: ConfirmLevel;
	title: string;
	description?: React.ReactNode;
	/** What will be lost; shown for medium and high levels. */
	consequences?: React.ReactNode;
	/** Required for the high level: the text the user must type. */
	confirmText?: string;
	confirmLabel?: string;
	onConfirm: () => Promise<unknown> | unknown;
	/** The trigger. Leave it out and pass `open` to open the dialog from a menu item. */
	children?: React.ReactNode;
	disabled?: boolean;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}

export function ConfirmDialog({
	level = "low",
	title,
	description,
	consequences,
	confirmText,
	confirmLabel = "Confirm",
	onConfirm,
	children,
	disabled,
	open: controlledOpen,
	onOpenChange,
}: Props) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = controlledOpen ?? internalOpen;
	const setOpen = (next: boolean) => {
		setInternalOpen(next);
		onOpenChange?.(next);
	};
	const [typed, setTyped] = useState("");
	const [pending, setPending] = useState(false);
	const inputId = useId();

	const needsTyping = level === "high" && !!confirmText;
	const canConfirm = !needsTyping || typed.trim() === confirmText;
	const isDestructive = level !== "low";

	const handleOpenChange = (next: boolean) => {
		if (pending) return;
		setOpen(next);
		if (!next) setTyped("");
	};

	const handleConfirm = async () => {
		setPending(true);
		try {
			await onConfirm();
			setOpen(false);
			setTyped("");
		} finally {
			setPending(false);
		}
	};

	return (
		<AlertDialog open={open} onOpenChange={handleOpenChange}>
			{children && (
				<AlertDialogTrigger asChild disabled={disabled}>
					{children}
				</AlertDialogTrigger>
			)}
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					{description && (
						<AlertDialogDescription>{description}</AlertDialogDescription>
					)}
				</AlertDialogHeader>
				{isDestructive && consequences && (
					<div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
						{consequences}
					</div>
				)}
				{needsTyping && (
					<div className="flex flex-col gap-2">
						<Label htmlFor={inputId} className="font-normal">
							To confirm, type{" "}
							<span className="font-mono font-semibold break-all">
								{confirmText}
							</span>
						</Label>
						<Input
							id={inputId}
							value={typed}
							onChange={(e) => setTyped(e.target.value)}
							autoComplete="off"
							spellCheck={false}
						/>
					</div>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
					<Button
						variant={isDestructive ? "destructive" : "default"}
						onClick={handleConfirm}
						disabled={!canConfirm}
						isLoading={pending}
					>
						{confirmLabel}
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
