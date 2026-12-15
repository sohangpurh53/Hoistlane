import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";

export interface ResponsiveTab<T extends string> {
	value: T;
	label: string;
	content: React.ReactNode;
}

/** Line tabs on md+, a "Section" dropdown on phones so no tab hides off-screen. */
export function ResponsiveTabs<T extends string>({
	tabs,
	value,
	onValueChange,
}: {
	tabs: ResponsiveTab<T>[];
	value: T;
	onValueChange: (value: T) => void;
}) {
	const change = (next: string) => onValueChange(next as T);

	return (
		<Tabs value={value} onValueChange={change} className="min-w-0 gap-4">
			<div className="md:hidden">
				<Select value={value} onValueChange={change}>
					<SelectTrigger aria-label="Section" className="w-full">
						<span className="text-muted-foreground">Section:</span>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{tabs.map((tab) => (
							<SelectItem key={tab.value} value={tab.value}>
								{tab.label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
			<TabsList
				variant="line"
				className="hidden h-auto w-full justify-start gap-0 overflow-x-auto border-b p-0 no-scrollbar md:flex"
			>
				{tabs.map((tab) => (
					<TabsTrigger
						key={tab.value}
						value={tab.value}
						className="-mb-px flex-none rounded-none border-0 border-b-2 border-transparent px-3 py-2 data-[state=active]:border-brand data-[state=active]:shadow-none"
					>
						{tab.label}
					</TabsTrigger>
				))}
			</TabsList>
			{tabs.map((tab) => (
				<TabsContent key={tab.value} value={tab.value} className="min-w-0">
					{tab.content}
				</TabsContent>
			))}
		</Tabs>
	);
}
