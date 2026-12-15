import { beforeEach, describe, expect, it, vi } from "vitest";

const mockMemberData = (role: string) => ({
	id: "member-1",
	role,
	userId: "user-1",
	organizationId: "org-1",
	accessedProjects: [] as string[],
	accessedServices: [] as string[],
	accessedEnvironments: [] as string[],
	accessedServers: [] as string[],
	canCreateProjects: false,
	canDeleteProjects: false,
	canCreateServices: false,
	canDeleteServices: false,
	canCreateEnvironments: false,
	canDeleteEnvironments: false,
	canAccessToTraefikFiles: false,
	canAccessToDocker: false,
	canAccessToAPI: false,
	canAccessToSSHKeys: false,
	canAccessToGitProviders: false,
	user: { id: "user-1", email: "test@test.com" },
});

let memberToReturn = mockMemberData("member");

vi.mock("@hoistlane/server/db", () => ({
	db: {
		query: {
			member: {
				findFirst: vi.fn(() => Promise.resolve(memberToReturn)),
				findMany: vi.fn(() => Promise.resolve([])),
			},
		},
	},
}));

const { checkPermission, resolvePermissions } = await import(
	"@hoistlane/server/services/permission"
);

const ctx = {
	user: { id: "user-1" },
	session: { activeOrganizationId: "org-1" },
};

beforeEach(() => {
	vi.clearAllMocks();
	memberToReturn = mockMemberData("member");
});

describe("server.terminal", () => {
	it("a member cannot open a terminal", async () => {
		await expect(
			checkPermission(ctx, { server: ["terminal"] }),
		).rejects.toThrow();

		const perms = await resolvePermissions(ctx);
		expect(perms.server.terminal).toBe(false);
	});

	it("owner and admin keep terminal access", async () => {
		for (const role of ["owner", "admin"]) {
			memberToReturn = mockMemberData(role);
			await expect(
				checkPermission(ctx, { server: ["terminal"] }),
			).resolves.toBeUndefined();

			const perms = await resolvePermissions(ctx);
			expect(perms.server.terminal).toBe(true);
		}
	});
});
