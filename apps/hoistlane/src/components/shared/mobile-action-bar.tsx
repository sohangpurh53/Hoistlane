import { cn } from "~/lib/utils";

interface Props {
	children: React.ReactNode;
	className?: string;
	/** Keep the bar fixed on larger screens too, e.g. for bulk selection. */
	alwaysSticky?: boolean;
}

/**
 * Pins the main actions to the bottom of the screen on phones so they stay reachable
 * after scrolling. On md+ it renders inline unless `alwaysSticky` is set.
 */
export function MobileActionBar({ children, className, alwaysSticky }: Props) {
	return (
		<>
			<div aria-hidden className={cn("h-20", !alwaysSticky && "md:hidden")} />
			<div
				role="toolbar"
				className={cn(
					"fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgb(0_0_0/0.06)] [&_button]:min-h-10",
					!alwaysSticky &&
						"md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:shadow-none",
					className,
				)}
			>
				{children}
			</div>
		</>
	);
}
