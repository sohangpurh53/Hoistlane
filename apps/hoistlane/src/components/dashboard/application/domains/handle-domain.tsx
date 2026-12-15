import {
	INVALID_HOSTNAME_MESSAGE,
	VALID_HOSTNAME_REGEX,
} from "@hoistlane/server/utils/hostname-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Link } from "@tanstack/react-router";
import { DatabaseZap, Dices, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import z from "zod";
import { AlertBlock } from "~/components/shared/alert-block";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input, NumberInput } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "~/components/ui/sheet";
import { Switch } from "~/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "~/components/ui/tooltip";
import { DOMAIN_STEPS, firstStepWithError } from "~/lib/domain-steps";
import { cn } from "~/lib/utils";
import { api } from "~/utils/api";
import {
	composeHost,
	rootMatchesPatterns,
	SUBDOMAIN_REGEX,
} from "../../settings/root-domains/utils";
import { showCertificateConflictsHint } from "../../settings/servers/actions/fix-certificate-conflicts";
import { COMPOSE_REDEPLOY_TOAST, ComposeRedeployAlert } from "./redeploy-hint";

export type CacheType = "fetch" | "cache";

export const domain = z
	.object({
		mode: z.enum(["registered", "custom"]),
		host: z.string(),
		rootDomainId: z.string().optional(),
		subdomain: z.string().optional(),
		path: z.string().min(1).optional(),
		internalPath: z.string().optional(),
		stripPath: z.boolean().optional(),
		compress: z.boolean().optional(),
		securityHeaders: z.boolean().optional(),
		port: z
			.number()
			.min(1, { message: "Port must be at least 1" })
			.max(65535, { message: "Port must be 65535 or below" })
			.optional(),
		useCustomEntrypoint: z.boolean(),
		customEntrypoint: z.string().optional(),
		https: z.boolean().optional(),
		certificateType: z.enum(["letsencrypt", "none", "custom"]).optional(),
		customCertResolver: z.string().optional(),
		serviceName: z.string().optional(),
		domainType: z.enum(["application", "compose", "preview"]).optional(),
		middlewares: z.array(z.string()).optional(),
	})
	.superRefine((input, ctx) => {
		if (input.mode === "custom") {
			if (!input.host) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["host"],
					message: "Add a hostname",
				});
			} else if (input.host !== input.host.trim()) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["host"],
					message: "Domain name cannot have leading or trailing spaces",
				});
			} else if (!VALID_HOSTNAME_REGEX.test(input.host)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["host"],
					message: INVALID_HOSTNAME_MESSAGE,
				});
			}
		} else {
			if (!input.rootDomainId) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["rootDomainId"],
					message: "Select a domain",
				});
			}
			if (input.subdomain && !SUBDOMAIN_REGEX.test(input.subdomain)) {
				ctx.addIssue({
					code: z.ZodIssueCode.custom,
					path: ["subdomain"],
					message:
						"Use lowercase letters, numbers and dashes, with dots between parts",
				});
			}
		}

		if (input.https && !input.certificateType) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["certificateType"],
				message: "Required",
			});
		}

		if (input.certificateType === "custom" && !input.customCertResolver) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["customCertResolver"],
				message: "Required",
			});
		}

		if (input.domainType === "compose" && !input.serviceName) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["serviceName"],
				message: "Required",
			});
		}

		// Validate stripPath requires a valid path
		if (input.stripPath && (!input.path || input.path === "/")) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["stripPath"],
				message:
					"Strip path can only be enabled when a path other than '/' is specified",
			});
		}

		// Validate internalPath starts with /
		if (
			input.internalPath &&
			input.internalPath !== "/" &&
			!input.internalPath.startsWith("/")
		) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["internalPath"],
				message: "Internal path must start with '/'",
			});
		}

		if (input.useCustomEntrypoint && !input.customEntrypoint) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ["customEntrypoint"],
				message: "Custom entry point must be specified",
			});
		}
	});

type Domain = z.infer<typeof domain>;

interface Props {
	id: string;
	type: "application" | "compose";
	domainId?: string;
	children: React.ReactNode;
}

export const AddDomain = ({ id, type, domainId = "", children }: Props) => {
	const [isOpen, setIsOpen] = useState(false);
	const [step, setStep] = useState(0);
	const [cacheType, setCacheType] = useState<CacheType>("cache");
	const [isManualInput, setIsManualInput] = useState(false);

	const utils = api.useUtils();
	const { data, refetch } = api.domain.one.useQuery(
		{
			domainId,
		},
		{
			enabled: isOpen && !!domainId,
		},
	);

	const { data: application } =
		type === "application"
			? api.application.one.useQuery(
					{
						applicationId: id,
					},
					{
						enabled: isOpen && !!id,
					},
				)
			: api.compose.one.useQuery(
					{
						composeId: id,
					},
					{
						enabled: isOpen && !!id,
					},
				);

	const { mutateAsync, isError, error, isPending } = domainId
		? api.domain.update.useMutation()
		: api.domain.create.useMutation();

	const { mutateAsync: generateDomain, isPending: isLoadingGenerate } =
		api.domain.generateDomain.useMutation();

	const { data: domainRestriction, isPending: restrictionPending } =
		api.domain.restriction.useQuery(undefined, { enabled: isOpen });

	const { data: canGenerateTraefikMeDomains } =
		api.domain.canGenerateTraefikMeDomains.useQuery(
			{
				serverId: application?.serverId || "",
			},
			{
				enabled: isOpen,
			},
		);

	const {
		data: services,
		isFetching: isLoadingServices,
		error: errorServices,
		refetch: refetchServices,
	} = api.compose.loadServices.useQuery(
		{
			composeId: id,
			type: cacheType,
		},
		{
			retry: false,
			refetchOnWindowFocus: false,
			enabled: isOpen && type === "compose" && !!id,
		},
	);

	const form = useForm<Domain>({
		resolver: zodResolver(domain),
		defaultValues: {
			mode: "custom",
			host: "",
			rootDomainId: undefined,
			subdomain: "",
			path: undefined,
			internalPath: undefined,
			stripPath: false,
			compress: true,
			securityHeaders: false,
			port: undefined,
			useCustomEntrypoint: false,
			customEntrypoint: undefined,
			https: false,
			certificateType: undefined,
			customCertResolver: undefined,
			serviceName: undefined,
			domainType: type,
			middlewares: [],
		},
		mode: "onChange",
	});

	const certificateType = form.watch("certificateType");
	const useCustomEntrypoint = form.watch("useCustomEntrypoint");
	const https = form.watch("https");
	const domainType = form.watch("domainType");
	const host = form.watch("host");
	const mode = form.watch("mode");
	const subdomain = form.watch("subdomain");
	const rootDomainId = form.watch("rootDomainId");
	const isTraefikMeDomain =
		(mode === "custom" && host?.includes("sslip.io")) || false;

	const { data: rootDomains } = api.rootDomain.all.useQuery(undefined, {
		enabled: isOpen,
	});
	const availableRootDomains = (rootDomains ?? []).filter(
		(root) =>
			!domainRestriction ||
			root.rootDomainId === data?.rootDomainId ||
			rootMatchesPatterns(root.domain, domainRestriction.patterns),
	);
	const selectedRootDomain = rootDomains?.find(
		(root) => root.rootDomainId === rootDomainId,
	);
	const registeredHost = selectedRootDomain
		? composeHost(subdomain ?? "", selectedRootDomain.domain)
		: "";

	const applyRootDomainDefaults = (id: string) => {
		const root = rootDomains?.find((item) => item.rootDomainId === id);
		if (!root || domainId) return;
		const useHttps = root.defaultHttps || !!domainRestriction?.requireHttps;
		form.setValue("https", useHttps);
		form.setValue(
			"certificateType",
			useHttps
				? root.defaultHttps
					? root.defaultCertificateType
					: "letsencrypt"
				: undefined,
		);
		if (!useHttps || root.defaultCertificateType !== "custom") {
			form.setValue("customCertResolver", undefined);
		}
	};

	useEffect(() => {
		if (data) {
			form.reset({
				...data,
				mode: data.rootDomainId ? "registered" : "custom",
				rootDomainId: data.rootDomainId ?? undefined,
				subdomain: data.subdomain ?? "",
				/* Convert null to undefined */
				path: data?.path || undefined,
				internalPath: data?.internalPath || undefined,
				stripPath: data?.stripPath || false,
				compress: data.compress,
				securityHeaders: data.securityHeaders,
				port: data?.port || undefined,
				useCustomEntrypoint: !!data.customEntrypoint,
				customEntrypoint: data.customEntrypoint || undefined,
				certificateType: data?.certificateType || undefined,
				customCertResolver: data?.customCertResolver || undefined,
				serviceName: data?.serviceName || undefined,
				domainType: data?.domainType || type,
				middlewares: data?.middlewares || [],
			});
		}

		if (!domainId) {
			form.reset({
				mode: "custom",
				host: "",
				rootDomainId: undefined,
				subdomain: "",
				path: undefined,
				internalPath: undefined,
				stripPath: false,
				compress: true,
				securityHeaders: false,
				port: undefined,
				useCustomEntrypoint: false,
				customEntrypoint: undefined,
				https: false,
				certificateType: undefined,
				customCertResolver: undefined,
				domainType: type,
				middlewares: [],
			});
		}
	}, [form, data, isOpen, domainId]);

	useEffect(() => {
		if (
			isOpen &&
			!domainId &&
			domainRestriction?.requireHttps &&
			!form.getFieldState("https").isDirty
		) {
			form.setValue("https", true);
			form.setValue("certificateType", "letsencrypt");
		}
	}, [form, isOpen, domainId, domainRestriction]);

	useEffect(() => {
		if (
			!isOpen ||
			domainId ||
			availableRootDomains.length === 0 ||
			form.getFieldState("mode").isDirty ||
			form.getValues("rootDomainId")
		) {
			return;
		}
		const initial =
			availableRootDomains.find((root) => root.isDefault) ??
			availableRootDomains[0];
		if (!initial) return;
		form.setValue("mode", "registered");
		form.setValue("rootDomainId", initial.rootDomainId);
		applyRootDomainDefaults(initial.rootDomainId);
	}, [isOpen, domainId, rootDomains, domainRestriction]);

	// Separate effect for handling custom cert resolver validation
	useEffect(() => {
		if (certificateType === "custom") {
			form.trigger("customCertResolver");
		}
	}, [certificateType, form]);

	const onModeChange = (value: string) => {
		if (value !== "registered" && value !== "custom") return;
		form.setValue("mode", value, { shouldDirty: true });
		if (value === "custom" && registeredHost && !form.getValues("host")) {
			form.setValue("host", registeredHost);
		}
		if (value === "registered" && !form.getValues("rootDomainId")) {
			const initial =
				availableRootDomains.find((root) => root.isDefault) ??
				availableRootDomains[0];
			if (initial) {
				form.setValue("rootDomainId", initial.rootDomainId);
				applyRootDomainDefaults(initial.rootDomainId);
			}
		}
		form.clearErrors(["host", "subdomain", "rootDomainId"]);
	};

	const dictionary = {
		success: domainId ? "Domain Updated" : "Domain Created",
		error: domainId ? "Error updating the domain" : "Error creating the domain",
		submit: domainId ? "Save domain" : "Add domain",
		title: domainId ? "Edit domain" : "Add domain",
	};

	const isLastStep = step === DOMAIN_STEPS.length - 1;
	const goToStep = async (next: number) => {
		if (next > step) {
			const fields = DOMAIN_STEPS.slice(step, next).flatMap((item) => [
				...item.fields,
			]);
			if (!(await form.trigger(fields))) return;
		}
		setStep(next);
	};
	const submit = form.handleSubmit(onSubmitValues, (errors) =>
		setStep(firstStepWithError(Object.keys(errors))),
	);

	async function onSubmitValues(values: Domain) {
		const {
			mode: submitMode,
			rootDomainId: submitRootDomainId,
			subdomain: submitSubdomain,
			...data
		} = values;
		const root =
			submitMode === "registered"
				? rootDomains?.find((item) => item.rootDomainId === submitRootDomainId)
				: undefined;
		const normalizedSubdomain = (submitSubdomain ?? "").trim().toLowerCase();

		await mutateAsync({
			domainId,
			...(data.domainType === "application" && {
				applicationId: id,
			}),
			...(data.domainType === "compose" && {
				composeId: id,
			}),
			...data,
			host: root
				? composeHost(normalizedSubdomain, root.domain)
				: data.host.trim(),
			rootDomainId: root ? root.rootDomainId : null,
			subdomain: root ? normalizedSubdomain : null,
			customEntrypoint: data.useCustomEntrypoint ? data.customEntrypoint : null,
		})
			.then(async (result) => {
				toast.success(
					dictionary.success,
					data.domainType === "compose"
						? { description: COMPOSE_REDEPLOY_TOAST }
						: undefined,
				);
				showCertificateConflictsHint(result.certificateConflicts);

				if (data.domainType === "application") {
					await utils.domain.byApplicationId.invalidate({
						applicationId: id,
					});
					await utils.application.readTraefikConfig.invalidate({
						applicationId: id,
					});
				} else if (data.domainType === "compose") {
					await utils.domain.byComposeId.invalidate({
						composeId: id,
					});
				}

				if (domainId) {
					refetch();
				}
				setIsOpen(false);
			})
			.catch((e) => {
				console.log(e);
				toast.error(dictionary.error);
			});
	}
	return (
		<Sheet
			open={isOpen}
			onOpenChange={(open) => {
				setIsOpen(open);
				if (open) setStep(0);
			}}
		>
			<SheetTrigger asChild>{children}</SheetTrigger>
			<SheetContent className="w-full gap-0 p-0 sm:max-w-xl!">
				<SheetHeader className="border-b pr-12">
					<SheetTitle>{dictionary.title}</SheetTitle>
					<SheetDescription>
						Step {step + 1} of {DOMAIN_STEPS.length}:{" "}
						{DOMAIN_STEPS[step]?.description}
					</SheetDescription>
					<ol className="mt-2 grid grid-cols-3 gap-2">
						{DOMAIN_STEPS.map((item, index) => (
							<li key={item.title}>
								<button
									type="button"
									onClick={() => goToStep(index)}
									aria-current={index === step ? "step" : undefined}
									className={cn(
										"flex w-full flex-col items-start gap-1 rounded-md text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
										index === step
											? "font-medium text-foreground"
											: "text-muted-foreground",
									)}
								>
									<span
										aria-hidden
										className={cn(
											"h-1 w-full rounded-full bg-muted",
											index <= step && "bg-brand",
										)}
									/>
									{index + 1}. {item.title}
								</button>
							</li>
						))}
					</ol>
				</SheetHeader>
				<Form {...form}>
					<form
						id="hook-form"
						onSubmit={(event) => {
							event.preventDefault();
							if (isLastStep) void submit();
							else void goToStep(step + 1);
						}}
						className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
					>
						{isError && <AlertBlock type="error">{error?.message}</AlertBlock>}
						{type === "compose" && <ComposeRedeployAlert />}
						<div className="flex flex-col gap-4">
							<div className="flex flex-col gap-2">
								<div
									className={cn("flex flex-col gap-4", step !== 0 && "hidden")}
								>
									<div className="flex flex-row items-end w-full gap-4">
										{domainType === "compose" && (
											<div className="flex flex-col gap-2 w-full">
												{errorServices && (
													<AlertBlock type="warning" className="wrap-anywhere">
														{errorServices?.message}
													</AlertBlock>
												)}
												<FormField
													control={form.control}
													name="serviceName"
													render={({ field }) => (
														<FormItem className="w-full">
															<FormLabel>Service Name</FormLabel>
															<div className="flex gap-2">
																{isManualInput ? (
																	<FormControl>
																		<Input
																			placeholder="Enter service name manually"
																			{...field}
																			className="w-full"
																		/>
																	</FormControl>
																) : (
																	<Select
																		onValueChange={field.onChange}
																		defaultValue={field.value || ""}
																	>
																		<FormControl>
																			<SelectTrigger>
																				<SelectValue placeholder="Select a service name" />
																			</SelectTrigger>
																		</FormControl>

																		<SelectContent>
																			{services?.map((service, index) => (
																				<SelectItem
																					value={service}
																					key={`${service}-${index}`}
																				>
																					{service}
																				</SelectItem>
																			))}
																			<SelectItem value="none" disabled>
																				Empty
																			</SelectItem>
																		</SelectContent>
																	</Select>
																)}
																{!isManualInput && (
																	<>
																		<TooltipProvider delayDuration={0}>
																			<Tooltip>
																				<TooltipTrigger asChild>
																					<Button
																						variant="secondary"
																						type="button"
																						isLoading={isLoadingServices}
																						onClick={() => {
																							if (cacheType === "fetch") {
																								refetchServices();
																							} else {
																								setCacheType("fetch");
																							}
																						}}
																					>
																						<RefreshCw className="size-4 text-muted-foreground" />
																					</Button>
																				</TooltipTrigger>
																				<TooltipContent
																					side="left"
																					sideOffset={5}
																					className="max-w-40"
																				>
																					<p>
																						Fetch: Will clone the repository and
																						load the services
																					</p>
																				</TooltipContent>
																			</Tooltip>
																		</TooltipProvider>
																		<TooltipProvider delayDuration={0}>
																			<Tooltip>
																				<TooltipTrigger asChild>
																					<Button
																						variant="secondary"
																						type="button"
																						isLoading={isLoadingServices}
																						onClick={() => {
																							if (cacheType === "cache") {
																								refetchServices();
																							} else {
																								setCacheType("cache");
																							}
																						}}
																					>
																						<DatabaseZap className="size-4 text-muted-foreground" />
																					</Button>
																				</TooltipTrigger>
																				<TooltipContent
																					side="left"
																					sideOffset={5}
																					className="max-w-40"
																				>
																					<p>
																						Cache: If you previously deployed
																						this compose, it will read the
																						services from the last
																						deployment/fetch from the repository
																					</p>
																				</TooltipContent>
																			</Tooltip>
																		</TooltipProvider>
																	</>
																)}
																<TooltipProvider delayDuration={0}>
																	<Tooltip>
																		<TooltipTrigger asChild>
																			<Button
																				variant="secondary"
																				type="button"
																				onClick={() => {
																					setIsManualInput(!isManualInput);
																					if (!isManualInput) {
																						field.onChange("");
																					}
																				}}
																			>
																				{isManualInput ? (
																					<RefreshCw className="size-4 text-muted-foreground" />
																				) : (
																					<span className="text-xs text-muted-foreground">
																						Manual
																					</span>
																				)}
																			</Button>
																		</TooltipTrigger>
																		<TooltipContent
																			side="left"
																			sideOffset={5}
																			className="max-w-40"
																		>
																			<p>
																				{isManualInput
																					? "Switch to service selection"
																					: "Enter service name manually"}
																			</p>
																		</TooltipContent>
																	</Tooltip>
																</TooltipProvider>
															</div>

															<FormMessage />
														</FormItem>
													)}
												/>
											</div>
										)}
									</div>
									{rootDomains && rootDomains.length > 0 ? (
										<Tabs value={mode} onValueChange={onModeChange}>
											<TabsList>
												<TabsTrigger value="registered">
													Registered domain
												</TabsTrigger>
												<TabsTrigger value="custom">Custom host</TabsTrigger>
											</TabsList>
										</Tabs>
									) : (
										rootDomains && (
											<p className="text-xs text-muted-foreground">
												<Link
													to="/dashboard/domains"
													search={{ tab: "root" }}
													className="text-brand-text underline-offset-4 hover:underline"
												>
													Add root domains under Domains
												</Link>{" "}
												to pick a subdomain from a list.
											</p>
										)
									)}
									{mode === "registered" ? (
										<div className="flex flex-col gap-2">
											<Label>Host</Label>
											<div className="flex items-start gap-2">
												<FormField
													control={form.control}
													name="subdomain"
													render={({ field }) => (
														<FormItem className="flex-1">
															<FormControl>
																<Input
																	placeholder="api"
																	{...field}
																	value={field.value ?? ""}
																	onChange={(e) =>
																		field.onChange(e.target.value.toLowerCase())
																	}
																/>
															</FormControl>
															<FormMessage />
														</FormItem>
													)}
												/>
												<span className="pt-2 text-muted-foreground">.</span>
												<FormField
													control={form.control}
													name="rootDomainId"
													render={({ field }) => (
														<FormItem className="flex-1">
															<Select
																value={field.value ?? ""}
																onValueChange={(value) => {
																	field.onChange(value);
																	applyRootDomainDefaults(value);
																}}
															>
																<FormControl>
																	<SelectTrigger>
																		<SelectValue placeholder="Select a domain" />
																	</SelectTrigger>
																</FormControl>
																<SelectContent>
																	{availableRootDomains.map((root) => (
																		<SelectItem
																			key={root.rootDomainId}
																			value={root.rootDomainId}
																		>
																			{root.domain}
																		</SelectItem>
																	))}
																	{availableRootDomains.length === 0 && (
																		<SelectItem value="none" disabled>
																			No allowed domains
																		</SelectItem>
																	)}
																</SelectContent>
															</Select>
															<FormMessage />
														</FormItem>
													)}
												/>
											</div>
											{registeredHost && (
												<p className="text-sm text-muted-foreground">
													Preview:{" "}
													<span className="font-mono text-foreground">
														{https ? "https" : "http"}://{registeredHost}
													</span>
												</p>
											)}
											{!subdomain && selectedRootDomain && (
												<p className="text-xs text-muted-foreground">
													Leave the subdomain empty to use{" "}
													{selectedRootDomain.domain} itself.
												</p>
											)}
											{domainRestriction && (
												<p className="text-sm text-muted-foreground">
													Allowed: {domainRestriction.patterns.join(", ")}
													{domainRestriction.requireHttps &&
														" (HTTPS required)"}
												</p>
											)}
										</div>
									) : (
										<FormField
											control={form.control}
											name="host"
											render={({ field }) => (
												<FormItem>
													{!canGenerateTraefikMeDomains &&
														field.value.includes("sslip.io") && (
															<AlertBlock type="warning">
																You need to set an IP address in your{" "}
																<Link
																	to="/dashboard/servers/$serverId"
																	params={{ serverId: "local" }}
																	search={{ tab: "web-server" }}
																	className="text-primary"
																>
																	{application?.serverId
																		? "Remote Servers -> Server -> Edit Server -> Update IP Address"
																		: "Web Server -> Server -> Update Server IP"}
																</Link>{" "}
																to make your sslip.io domain work.
															</AlertBlock>
														)}
													{isTraefikMeDomain && (
														<AlertBlock type="info">
															<strong>Note:</strong> sslip.io is a public HTTP
															service and does not support SSL/HTTPS. HTTPS and
															certificate options will not have any effect.
														</AlertBlock>
													)}
													<FormLabel>Host</FormLabel>
													<div className="flex gap-2">
														<FormControl>
															<Input placeholder="api.example.com" {...field} />
														</FormControl>
														{!restrictionPending && !domainRestriction && (
															<TooltipProvider delayDuration={0}>
																<Tooltip>
																	<TooltipTrigger asChild>
																		<Button
																			variant="secondary"
																			type="button"
																			isLoading={isLoadingGenerate}
																			onClick={() => {
																				generateDomain({
																					appName: application?.appName || "",
																					serverId: application?.serverId || "",
																				})
																					.then((domain) => {
																						field.onChange(domain);
																					})
																					.catch((err) => {
																						toast.error(err.message);
																					});
																			}}
																		>
																			<Dices className="size-4 text-muted-foreground" />
																		</Button>
																	</TooltipTrigger>
																	<TooltipContent
																		side="left"
																		sideOffset={5}
																		className="max-w-40"
																	>
																		<p>Generate sslip.io domain</p>
																	</TooltipContent>
																</Tooltip>
															</TooltipProvider>
														)}
													</div>
													{domainRestriction && (
														<FormDescription>
															Allowed: {domainRestriction.patterns.join(", ")}
															{domainRestriction.requireHttps &&
																" (HTTPS required)"}
														</FormDescription>
													)}

													<FormMessage />
												</FormItem>
											)}
										/>
									)}

									<FormField
										control={form.control}
										name="path"
										render={({ field }) => {
											return (
												<FormItem>
													<FormLabel>Path</FormLabel>
													<FormControl>
														<Input placeholder={"/"} {...field} />
													</FormControl>
													<FormMessage />
												</FormItem>
											);
										}}
									/>
								</div>
								<div
									className={cn("flex flex-col gap-4", step !== 1 && "hidden")}
								>
									<FormField
										control={form.control}
										name="internalPath"
										render={({ field }) => {
											return (
												<FormItem>
													<FormLabel>Internal Path</FormLabel>
													<FormDescription>
														The path where your application expects to receive
														requests internally (defaults to "/")
													</FormDescription>
													<FormControl>
														<Input placeholder={"/"} {...field} />
													</FormControl>
													<FormMessage />
												</FormItem>
											);
										}}
									/>

									<FormField
										control={form.control}
										name="stripPath"
										render={({ field }) => (
											<FormItem className="flex flex-row items-center justify-between p-3 border rounded-lg shadow-xs">
												<div className="space-y-0.5">
													<FormLabel>Strip Path</FormLabel>
													<FormDescription>
														Remove the external path from the request before
														forwarding to the application
													</FormDescription>
													<FormMessage />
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

									<FormField
										control={form.control}
										name="port"
										render={({ field }) => {
											return (
												<FormItem>
													<FormLabel>Container Port</FormLabel>
													<FormDescription>
														The port where your application is running inside
														the container (e.g., 3000 for Node.js, 80 for Nginx,
														8080 for Java)
													</FormDescription>
													<FormControl>
														<NumberInput placeholder={"3000"} {...field} />
													</FormControl>
													<FormMessage />
												</FormItem>
											);
										}}
									/>

									<FormField
										control={form.control}
										name="useCustomEntrypoint"
										render={({ field }) => (
											<FormItem className="flex flex-row items-center justify-between p-3 mt-4 border rounded-lg shadow-xs">
												<div className="space-y-0.5">
													<FormLabel>Custom Entrypoint</FormLabel>
													<FormDescription>
														Use custom entrypoint for domain
														<br />
														"web" and/or "websecure" is used by default.
													</FormDescription>
													<FormMessage />
												</div>
												<FormControl>
													<Switch
														checked={field.value}
														onCheckedChange={(checked) => {
															field.onChange(checked);
															if (!checked) {
																form.setValue("customEntrypoint", undefined);
															}
														}}
													/>
												</FormControl>
											</FormItem>
										)}
									/>

									{useCustomEntrypoint && (
										<FormField
											control={form.control}
											name="customEntrypoint"
											render={({ field }) => (
												<FormItem className="w-full">
													<FormLabel>Entrypoint Name</FormLabel>
													<FormControl>
														<Input
															placeholder="Enter entrypoint name manually"
															{...field}
															className="w-full"
														/>
													</FormControl>
													<FormMessage />
												</FormItem>
											)}
										/>
									)}
								</div>
								<div
									className={cn("flex flex-col gap-4", step !== 2 && "hidden")}
								>
									<FormField
										control={form.control}
										name="https"
										render={({ field }) => (
											<FormItem className="flex flex-row items-center justify-between p-3 mt-4 border rounded-lg shadow-xs">
												<div className="space-y-0.5">
													<FormLabel>HTTPS</FormLabel>
													<FormDescription>
														Automatically provision SSL Certificate.
													</FormDescription>
													<FormMessage />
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

									{https && (
										<>
											<FormField
												control={form.control}
												name="certificateType"
												render={({ field }) => {
													return (
														<FormItem>
															<FormLabel>Certificate Provider</FormLabel>
															<Select
																onValueChange={(value) => {
																	field.onChange(value);
																	if (value !== "custom") {
																		form.setValue(
																			"customCertResolver",
																			undefined,
																		);
																	}
																}}
																value={field.value}
															>
																<FormControl>
																	<SelectTrigger>
																		<SelectValue placeholder="Select a certificate provider" />
																	</SelectTrigger>
																</FormControl>
																<SelectContent>
																	<SelectItem value={"none"}>None</SelectItem>
																	<SelectItem value={"letsencrypt"}>
																		Let's Encrypt
																	</SelectItem>
																	<SelectItem value={"custom"}>
																		Custom Resolver
																	</SelectItem>
																</SelectContent>
															</Select>
															<FormDescription>
																{field.value === "none" && (
																	<>
																		<strong>None</strong> serves TLS using any
																		certificate you created in the{" "}
																		<Link
																			to="/dashboard/domains"
																			search={{ tab: "certificates" }}
																			className="text-primary"
																		>
																			Certificates
																		</Link>{" "}
																		section whose CN/SAN matches this host —
																		Traefik selects it automatically via SNI.
																	</>
																)}
																{field.value === "letsencrypt" && (
																	<>
																		<strong>Let's Encrypt</strong>{" "}
																		auto-provisions a certificate automatically
																		for this host.
																	</>
																)}
																{field.value === "custom" && (
																	<>
																		<strong>Custom Resolver</strong> gets a
																		certificate from a cert resolver you added
																		to Traefik's static configuration (
																		<code>traefik.yml</code>). For a certificate
																		you uploaded, use <strong>None</strong>.
																	</>
																)}
																{!field.value &&
																	"Select a certificate provider to see how TLS will be served for this host."}
															</FormDescription>
															<FormMessage />
														</FormItem>
													);
												}}
											/>

											{certificateType === "custom" && (
												<FormField
													control={form.control}
													name="customCertResolver"
													render={({ field }) => {
														return (
															<FormItem>
																<FormLabel>Resolver Name</FormLabel>
																<FormDescription>
																	The resolver's name in your Traefik static
																	configuration, e.g. <code>myresolver</code>.
																</FormDescription>
																<FormControl>
																	<Input
																		className="w-full"
																		placeholder="e.g. myresolver"
																		{...field}
																		value={field.value || ""}
																		onChange={(e) => {
																			field.onChange(e);
																			form.trigger("customCertResolver");
																		}}
																	/>
																</FormControl>
																<FormMessage />
															</FormItem>
														);
													}}
												/>
											)}
										</>
									)}
									<FormField
										control={form.control}
										name="compress"
										render={({ field }) => (
											<FormItem className="flex flex-row items-center justify-between p-3 border rounded-lg shadow-xs">
												<div className="space-y-0.5">
													<FormLabel>Compression</FormLabel>
													<FormDescription>
														Compress responses with gzip, Brotli or zstd when
														the browser supports it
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

									<FormField
										control={form.control}
										name="securityHeaders"
										render={({ field }) => (
											<FormItem className="flex flex-row items-center justify-between p-3 border rounded-lg shadow-xs">
												<div className="space-y-0.5">
													<FormLabel>Security Headers</FormLabel>
													<FormDescription>
														Adds X-Content-Type-Options, Referrer-Policy,
														X-Frame-Options: SAMEORIGIN and, with HTTPS, HSTS.
														Turn off if the app must be embedded on other sites.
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
								</div>
								<div
									className={cn("flex flex-col gap-4", step !== 1 && "hidden")}
								>
									<FormField
										control={form.control}
										name="middlewares"
										render={({ field }) => (
											<FormItem>
												<div className="flex items-center gap-2">
													<FormLabel>Middlewares</FormLabel>
													<TooltipProvider>
														<Tooltip>
															<TooltipTrigger type="button">
																<div className="size-4 rounded-full bg-muted flex items-center justify-center text-[10px] font-bold">
																	?
																</div>
															</TooltipTrigger>
															<TooltipContent className="max-w-[300px]">
																<p>
																	Add Traefik middleware references. Middlewares
																	must be defined in your Traefik configuration.
																</p>
															</TooltipContent>
														</Tooltip>
													</TooltipProvider>
												</div>
												<div className="flex flex-wrap gap-2 mb-2">
													{field.value?.map((name, index) => (
														<Badge key={index} variant="secondary">
															{name}
															<X
																className="ml-1 size-3 cursor-pointer"
																onClick={() => {
																	const newMiddlewares = [
																		...(field.value || []),
																	];
																	newMiddlewares.splice(index, 1);
																	form.setValue("middlewares", newMiddlewares);
																}}
															/>
														</Badge>
													))}
												</div>
												<FormControl>
													<div className="flex gap-2">
														<Input
															placeholder="e.g., rate-limit@file, auth@file"
															onKeyDown={(e) => {
																if (e.key === "Enter") {
																	e.preventDefault();
																	const input = e.currentTarget;
																	const value = input.value.trim();
																	if (value && !field.value?.includes(value)) {
																		form.setValue("middlewares", [
																			...(field.value || []),
																			value,
																		]);
																		input.value = "";
																	}
																}
															}}
														/>
														<Button
															type="button"
															variant="secondary"
															onClick={() => {
																const input = document.querySelector(
																	'input[placeholder="e.g., rate-limit@file, auth@file"]',
																) as HTMLInputElement;
																const value = input.value.trim();
																if (value && !field.value?.includes(value)) {
																	form.setValue("middlewares", [
																		...(field.value || []),
																		value,
																	]);
																	input.value = "";
																}
															}}
														>
															Add
														</Button>
													</div>
												</FormControl>
												<FormMessage />
											</FormItem>
										)}
									/>
								</div>
							</div>
						</div>
					</form>

					<SheetFooter className="flex-row justify-between border-t">
						<Button
							type="button"
							variant="outline"
							disabled={step === 0}
							onClick={() => setStep(step - 1)}
						>
							Back
						</Button>
						<Button
							isLoading={isLastStep && isPending}
							form="hook-form"
							type="submit"
							variant={isLastStep ? "default" : "secondary"}
						>
							{isLastStep ? dictionary.submit : "Next"}
						</Button>
					</SheetFooter>
				</Form>
			</SheetContent>
		</Sheet>
	);
};
