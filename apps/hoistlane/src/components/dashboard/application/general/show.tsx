import { toast } from "sonner";
import { ShowBuildChooseForm } from "~/components/dashboard/application/build/show";
import { ShowProviderForm } from "~/components/dashboard/application/general/generic/show";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Switch } from "~/components/ui/switch";
import { api } from "~/utils/api";

interface Props {
	applicationId: string;
}

function BuildSwitch({
	label,
	description,
	checked,
	onCheckedChange,
}: {
	label: string;
	description: string;
	checked: boolean;
	onCheckedChange: (enabled: boolean) => void;
}) {
	return (
		<div className="flex flex-row items-center justify-between gap-4 rounded-md border px-4 py-3">
			<span className="flex flex-col gap-0.5">
				<span className="text-sm font-medium">{label}</span>
				<span className="text-xs text-muted-foreground">{description}</span>
			</span>
			<Switch
				aria-label={label}
				checked={checked}
				onCheckedChange={onCheckedChange}
			/>
		</div>
	);
}

export const ShowGeneralApplication = ({ applicationId }: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canUpdateService = permissions?.service.create ?? false;
	const { data, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { mutateAsync: update } = api.application.update.useMutation();

	const toggle = async (
		field: "autoDeploy" | "cleanCache",
		enabled: boolean,
		label: string,
	) => {
		await update({ applicationId, [field]: enabled })
			.then(async () => {
				toast.success(`${label} updated`);
				await refetch();
			})
			.catch(() => {
				toast.error(`Error updating ${label.toLowerCase()}`);
			});
	};

	return (
		<>
			{canUpdateService && (
				<Card className="bg-background">
					<CardHeader>
						<CardTitle className="text-xl">Build options</CardTitle>
					</CardHeader>
					<CardContent className="grid gap-3 md:grid-cols-2">
						<BuildSwitch
							label="Autodeploy"
							description="Deploy automatically when the source changes."
							checked={data?.autoDeploy || false}
							onCheckedChange={(enabled) =>
								toggle("autoDeploy", enabled, "Autodeploy")
							}
						/>
						<BuildSwitch
							label="Clean cache"
							description="Build without the Docker layer cache."
							checked={data?.cleanCache || false}
							onCheckedChange={(enabled) =>
								toggle("cleanCache", enabled, "Clean cache")
							}
						/>
					</CardContent>
				</Card>
			)}
			<ShowProviderForm applicationId={applicationId} />
			<ShowBuildChooseForm applicationId={applicationId} />
		</>
	);
};
