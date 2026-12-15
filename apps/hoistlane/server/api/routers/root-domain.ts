import {
	checkRootDomainDns,
	createRootDomain,
	findRootDomainById,
	findRootDomainsByOrganizationId,
	findServerInOrganization,
	getRootDomainUsage,
	getServerIpCandidates,
	getWildcardSslStatus,
	linkExistingDomains,
	refreshWildcardRouters,
	removeRootDomain,
	setDefaultRootDomain,
	updateRootDomain,
} from "@hoistlane/server";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";
import {
	apiCheckRootDomainDns,
	apiCreateRootDomain,
	apiFindRootDomain,
	apiUpdateRootDomain,
} from "@/server/db/schema";

export const rootDomainRouter = createTRPCRouter({
	all: protectedProcedure.query(({ ctx }) =>
		findRootDomainsByOrganizationId(ctx.session.activeOrganizationId),
	),

	create: adminProcedure
		.input(apiCreateRootDomain)
		.mutation(async ({ ctx, input }) => {
			const rootDomain = await createRootDomain(
				input,
				ctx.session.activeOrganizationId,
			);
			await audit(ctx, {
				action: "create",
				resourceType: "domain",
				resourceId: rootDomain.rootDomainId,
				resourceName: rootDomain.domain,
			});
			return rootDomain;
		}),

	update: adminProcedure
		.input(apiUpdateRootDomain)
		.mutation(async ({ ctx, input }) => {
			const before = await findRootDomainById(
				input.rootDomainId,
				ctx.session.activeOrganizationId,
			);
			const rootDomain = await updateRootDomain(
				input,
				ctx.session.activeOrganizationId,
			);
			if (
				before.certificateMode !== rootDomain.certificateMode &&
				(await getWildcardSslStatus()).applied
			) {
				await refreshWildcardRouters();
			}
			await audit(ctx, {
				action: "update",
				resourceType: "domain",
				resourceId: rootDomain.rootDomainId,
				resourceName: rootDomain.domain,
			});
			return rootDomain;
		}),

	delete: adminProcedure
		.input(apiFindRootDomain)
		.mutation(async ({ ctx, input }) => {
			const rootDomain = await removeRootDomain(
				input.rootDomainId,
				ctx.session.activeOrganizationId,
			);
			await audit(ctx, {
				action: "delete",
				resourceType: "domain",
				resourceId: rootDomain.rootDomainId,
				resourceName: rootDomain.domain,
			});
			return rootDomain;
		}),

	setDefault: adminProcedure
		.input(apiFindRootDomain)
		.mutation(async ({ ctx, input }) => {
			const rootDomain = await setDefaultRootDomain(
				input.rootDomainId,
				ctx.session.activeOrganizationId,
			);
			await audit(ctx, {
				action: "update",
				resourceType: "domain",
				resourceId: rootDomain.rootDomainId,
				resourceName: rootDomain.domain,
			});
			return rootDomain;
		}),

	usage: protectedProcedure
		.input(apiFindRootDomain)
		.query(({ ctx, input }) =>
			getRootDomainUsage(input.rootDomainId, ctx.session.activeOrganizationId),
		),

	checkDns: adminProcedure
		.input(apiCheckRootDomainDns)
		.query(async ({ ctx, input }) => {
			const rootDomain = await findRootDomainById(
				input.rootDomainId,
				ctx.session.activeOrganizationId,
			);
			if (input.serverId) {
				await findServerInOrganization(
					input.serverId,
					ctx.session.activeOrganizationId,
				);
			}
			const serverIps = await getServerIpCandidates(input.serverId).catch(
				() => [] as string[],
			);
			return checkRootDomainDns(rootDomain, serverIps);
		}),

	linkExisting: adminProcedure
		.input(apiFindRootDomain)
		.mutation(async ({ ctx, input }) => {
			const count = await linkExistingDomains(
				input.rootDomainId,
				ctx.session.activeOrganizationId,
			);
			await audit(ctx, {
				action: "update",
				resourceType: "domain",
				resourceId: input.rootDomainId,
				metadata: { linked: count },
			});
			return count;
		}),
});
