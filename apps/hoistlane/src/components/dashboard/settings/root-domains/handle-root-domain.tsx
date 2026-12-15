import {
	INVALID_HOSTNAME_MESSAGE,
	VALID_HOSTNAME_REGEX,
} from "@hoistlane/server/utils/hostname-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { PenBoxIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AlertBlock } from "~/components/shared/alert-block";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { api, type RouterOutputs } from "~/utils/api";
import { normalizeRootDomain } from "./utils";

const schema = z.object({
	domain: z
		.string()
		.transform(normalizeRootDomain)
		.refine((val) => val.length > 0, { message: "Add a domain" })
		.refine((val) => val.includes("."), {
			message: "Use a full domain such as example.com",
		})
		.refine((val) => VALID_HOSTNAME_REGEX.test(val), {
			message: INVALID_HOSTNAME_MESSAGE,
		}),
	defaultHttps: z.boolean(),
	defaultCertificateType: z.enum(["letsencrypt", "none", "custom"]),
	isDefault: z.boolean(),
	certificateMode: z.enum(["http", "dns-cloudflare"]),
});

type Schema = z.input<typeof schema>;
type SchemaOutput = z.output<typeof schema>;

type RootDomain = RouterOutputs["rootDomain"]["all"][number];

interface Props {
	rootDomain?: RootDomain;
}

export const HandleRootDomain = ({ rootDomain }: Props) => {
	const [open, setOpen] = useState(false);
	const utils = api.useUtils();
	const isEdit = !!rootDomain;

	const createMutation = api.rootDomain.create.useMutation();
	const updateMutation = api.rootDomain.update.useMutation();
	const { mutateAsync: linkExisting } =
		api.rootDomain.linkExisting.useMutation();
	const { isError, error, isPending } = isEdit
		? updateMutation
		: createMutation;

	const form = useForm<Schema, unknown, SchemaOutput>({
		defaultValues: {
			domain: "",
			defaultHttps: true,
			defaultCertificateType: "letsencrypt",
			isDefault: false,
			certificateMode: "http",
		},
		resolver: zodResolver(schema),
	});

	const defaultHttps = form.watch("defaultHttps");

	useEffect(() => {
		if (!open) return;
		form.reset({
			domain: rootDomain?.domain ?? "",
			defaultHttps: rootDomain?.defaultHttps ?? true,
			defaultCertificateType:
				rootDomain?.defaultCertificateType ?? "letsencrypt",
			isDefault: rootDomain?.isDefault ?? false,
			certificateMode: rootDomain?.certificateMode ?? "http",
		});
	}, [open, rootDomain, form]);

	const onSubmit = async (values: SchemaOutput) => {
		try {
			if (rootDomain) {
				await updateMutation.mutateAsync({
					rootDomainId: rootDomain.rootDomainId,
					...values,
				});
				toast.success("Domain updated");
			} else {
				const created = await createMutation.mutateAsync(values);
				const createdId = created?.rootDomainId;
				toast.success("Domain added", {
					duration: 8000,
					description: `Point ${values.domain} and *.${values.domain} to your server IP (A record).`,
					action: createdId
						? {
								label: "Link existing",
								onClick: () => {
									linkExisting({ rootDomainId: createdId })
										.then(async (count) => {
											toast.success(`Linked ${count} existing domain(s)`);
											await utils.rootDomain.all.invalidate();
										})
										.catch((err) => toast.error(err.message));
								},
							}
						: undefined,
				});
			}
			await utils.rootDomain.all.invalidate();
			setOpen(false);
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: isEdit
						? "Error updating the domain"
						: "Error adding the domain",
			);
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				{isEdit ? (
					<Button
						variant="ghost"
						size="icon"
						className="group hover:bg-info/10"
						title="Edit"
					>
						<PenBoxIcon className="size-3.5 text-primary group-hover:text-info" />
					</Button>
				) : (
					<Button>
						<PlusIcon className="size-4" />
						Add Domain
					</Button>
				)}
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{isEdit ? "Edit Domain" : "Add Domain"}</DialogTitle>
					<DialogDescription>
						Services can then use any subdomain of this domain.
					</DialogDescription>
				</DialogHeader>
				{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}

				<Form {...form}>
					<form
						id="hook-form-root-domain"
						onSubmit={form.handleSubmit(onSubmit)}
						className="grid w-full gap-4"
					>
						<FormField
							control={form.control}
							name="domain"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Domain</FormLabel>
									<FormControl>
										<Input
											placeholder="example.com"
											{...field}
											onChange={(e) =>
												field.onChange(e.target.value.toLowerCase())
											}
											onBlur={(e) => {
												field.onChange(normalizeRootDomain(e.target.value));
												field.onBlur();
											}}
										/>
									</FormControl>
									<FormDescription>
										Without <code>https://</code> or <code>*.</code>, e.g.{" "}
										<code>example.com</code>.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="defaultHttps"
							render={({ field }) => (
								<FormItem className="flex flex-row items-center justify-between p-3 border rounded-lg shadow-xs">
									<div className="space-y-0.5">
										<FormLabel>HTTPS by default</FormLabel>
										<FormDescription>
											New service domains on this root start with HTTPS on.
										</FormDescription>
									</div>
									<FormControl>
										<Switch
											checked={field.value}
											onCheckedChange={field.onChange}
										/>
									</FormControl>
								</FormItem>
							)}
						/>

						{defaultHttps && (
							<FormField
								control={form.control}
								name="defaultCertificateType"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Default Certificate Provider</FormLabel>
										<Select onValueChange={field.onChange} value={field.value}>
											<FormControl>
												<SelectTrigger>
													<SelectValue placeholder="Select a certificate provider" />
												</SelectTrigger>
											</FormControl>
											<SelectContent>
												<SelectItem value="letsencrypt">
													Let's Encrypt
												</SelectItem>
												<SelectItem value="none">None</SelectItem>
												<SelectItem value="custom">Custom Resolver</SelectItem>
											</SelectContent>
										</Select>
										<FormMessage />
									</FormItem>
								)}
							/>
						)}

						<FormField
							control={form.control}
							name="certificateMode"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Let's Encrypt challenge</FormLabel>
									<Select onValueChange={field.onChange} value={field.value}>
										<FormControl>
											<SelectTrigger>
												<SelectValue />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											<SelectItem value="http">
												HTTP (one certificate per subdomain)
											</SelectItem>
											<SelectItem value="dns-cloudflare">
												DNS: Cloudflare (one wildcard certificate)
											</SelectItem>
										</SelectContent>
									</Select>
									<FormDescription>
										Cloudflare issues one <code>*.domain</code> certificate for
										every subdomain. It needs the Cloudflare token below the
										domain list to be saved and applied. Only services on the
										Hoistlane server use it; compose services pick it up on
										their next deploy.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="isDefault"
							render={({ field }) => (
								<FormItem className="flex flex-row items-start gap-3 space-y-0">
									<FormControl>
										<Checkbox
											checked={field.value}
											onCheckedChange={(checked) =>
												field.onChange(checked === true)
											}
										/>
									</FormControl>
									<div className="space-y-1 leading-none">
										<FormLabel>Default domain</FormLabel>
										<FormDescription>
											Used by the generate button and templates.
										</FormDescription>
									</div>
								</FormItem>
							)}
						/>
					</form>

					<DialogFooter>
						<Button
							isLoading={isPending}
							form="hook-form-root-domain"
							type="submit"
						>
							{isEdit ? "Update" : "Add"}
						</Button>
					</DialogFooter>
				</Form>
			</DialogContent>
		</Dialog>
	);
};
