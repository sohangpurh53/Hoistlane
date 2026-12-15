import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	memberFindFirst: vi.fn(),
	userFindFirst: vi.fn(),
	invitationFindFirst: vi.fn(),
	updateSet: vi.fn(),
}));

vi.mock("@hoistlane/server/services/sensitive-action", () => ({
	isSensitiveActionAllowed: vi.fn(async () => true),
	SENSITIVE_VERIFICATION_REQUIRED: "SENSITIVE_VERIFICATION_REQUIRED",
}));

vi.mock("@hoistlane/server/db", () => ({
	db: {
		query: {
			member: { findFirst: mocks.memberFindFirst },
			user: { findFirst: mocks.userFindFirst },
			invitation: { findFirst: mocks.invitationFindFirst },
		},
		update: vi.fn(() => ({
			set: (...args: unknown[]) => {
				mocks.updateSet(...args);
				return { where: () => Promise.resolve() };
			},
		})),
	},
}));

vi.mock("@hoistlane/server/index", () => ({ IS_CLOUD: false }));

vi.mock("@hoistlane/server/services/permission", () => ({
	checkPermission: vi.fn(async () => undefined),
}));

vi.mock("@/server/api/utils/audit", () => ({
	audit: vi.fn(async () => undefined),
}));
vi.mock("@/server/api/utils/plan-limits", () => ({
	assertMemberLimit: vi.fn(async () => undefined),
}));

const { organizationRouter } = await import(
	"@/server/api/routers/organization"
);

const callerAs = (role: string, userId = "caller-1") =>
	organizationRouter.createCaller({
		user: { id: userId, role },
		session: { activeOrganizationId: "org-a" },
	} as never);

const targetMember = (role: string) => ({
	id: "member-2",
	role,
	organizationId: "org-a",
	userId: "victim-1",
	user: { email: "victim@example.com" },
});

beforeEach(() => {
	vi.clearAllMocks();
	mocks.userFindFirst.mockResolvedValue(undefined);
	mocks.invitationFindFirst.mockResolvedValue(undefined);
});

describe("updateMemberRole — privileged roles keep working", () => {
	it("owner can promote a member to admin", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("member"));
		await expect(
			callerAs("owner").updateMemberRole({
				memberId: "member-2",
				role: "admin",
			}),
		).resolves.toBe(true);
		expect(mocks.updateSet).toHaveBeenCalledWith({ role: "admin" });
	});

	it("admin can promote a member to admin", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("member"));
		await expect(
			callerAs("admin").updateMemberRole({
				memberId: "member-2",
				role: "admin",
			}),
		).resolves.toBe(true);
	});

	it("rejects a role name other than admin or member", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("member"));
		await expect(
			callerAs("admin").updateMemberRole({
				memberId: "member-2",
				role: "deployer",
			}),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
		expect(mocks.updateSet).not.toHaveBeenCalled();
	});
});

describe("updateMemberRole — privilege escalation is blocked", () => {
	it("a member cannot promote a member to admin", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("member"));
		await expect(
			callerAs("member").updateMemberRole({
				memberId: "member-2",
				role: "admin",
			}),
		).rejects.toMatchObject({ code: "FORBIDDEN" });
		expect(mocks.updateSet).not.toHaveBeenCalled();
	});

	it("a member cannot demote an existing admin", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("admin"));
		await expect(
			callerAs("member").updateMemberRole({
				memberId: "member-2",
				role: "member",
			}),
		).rejects.toMatchObject({ code: "FORBIDDEN" });
	});

	it("an admin cannot change another admin's role (pre-existing rule)", async () => {
		mocks.memberFindFirst.mockResolvedValue(targetMember("admin"));
		await expect(
			callerAs("admin").updateMemberRole({
				memberId: "member-2",
				role: "member",
			}),
		).rejects.toMatchObject({ code: "FORBIDDEN" });
	});
});

describe("inviteMember — admin ceiling", () => {
	it("a member cannot invite an admin", async () => {
		await expect(
			callerAs("member").inviteMember({
				email: "new@example.com",
				role: "admin",
			}),
		).rejects.toMatchObject({ code: "FORBIDDEN" });
	});
});
