import { describe, expect, it, vi } from "vitest";
import type { Organization } from "../entity/organization";
import type { Role } from "../entity/role";
import type { Tenant } from "../entity/tenant";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import type { InvitationAcceptanceRepository } from "./adapter-interface/repository/InvitationAcceptanceRepository";
import { InvitationAcceptanceCreateUseCase } from "./invitationAcceptanceCreateUseCase";
import { InMemorySignInAttemptRepository } from "./testDoubles";
import {
	invitationFixture,
	InMemoryInvitationRepository,
	InMemoryOrganizationRepository,
	InMemoryRoleRepository,
	InMemorySessionRepository,
	InMemoryTenantRepository,
	InMemoryTenantUserOrganizationRepository,
	InMemoryTenantUserRepository,
	InMemoryTenantUserRoleRepository,
	InMemoryUserRepository,
	PrefixPasswordHasher,
	PrefixTokenHasher,
	FixedClock,
	SequenceIdGenerator,
	SequenceTokenGenerator,
} from "./testDoubles";

const tenant: Tenant = {
	id: "tenant-a",
	name: "Tenant A",
	status: "active",
	sourceMediaRetentionDays: 30,
	createdAt: "2026-12-01T00:00:00.000Z",
};
const ownerRole: Role = {
	id: "role-owner",
	tenantId: "tenant-a",
	name: "Owner",
	kind: "owner",
};
const organization: Organization = {
	id: "org-1",
	tenantId: "tenant-a",
	name: "Team",
	status: "active",
};
const existingUser: User = {
	id: "user-existing",
	email: "invitee@example.com",
	name: "Existing",
	displayLanguage: "en",
	passwordHash: "pw(known-password)",
	accountKind: "member",
};

class AcceptanceBatches implements InvitationAcceptanceRepository {
	calls: Parameters<InvitationAcceptanceRepository["acceptBatch"]>[0][] = [];
	async acceptBatch(
		input: Parameters<InvitationAcceptanceRepository["acceptBatch"]>[0],
	): Promise<"accepted" | "not_accepted"> {
		this.calls.push(input);
		return "accepted";
	}
}

const setup = (
	options: {
		invitation?: Parameters<typeof invitationFixture>[0];
		membership?: TenantUser["status"];
		withExistingUser?: boolean;
		existingWithoutPassword?: boolean;
		organizationIds?: readonly string[];
	} = {},
) => {
	const invitationRepository = new InMemoryInvitationRepository();
	const tenantRepository = new InMemoryTenantRepository();
	const userRepository = new InMemoryUserRepository();
	const tenantUserRepository = new InMemoryTenantUserRepository();
	const roleRepository = new InMemoryRoleRepository();
	const organizationRepository = new InMemoryOrganizationRepository();
	const tenantUserRoleRepository = new InMemoryTenantUserRoleRepository();
	const tenantUserOrganizationRepository =
		new InMemoryTenantUserOrganizationRepository();
	const sessionRepository = new InMemorySessionRepository();
	const signInAttemptRepository = new InMemorySignInAttemptRepository();
	const acceptanceBatches = new AcceptanceBatches();
	void tenantRepository.save(tenant);
	void roleRepository.save(ownerRole);
	void organizationRepository.save(organization);
	if (options.withExistingUser) {
		void userRepository.save(
			options.existingWithoutPassword
				? { ...existingUser, passwordHash: null }
				: existingUser,
		);
	}
	if (options.membership !== undefined) {
		void tenantUserRepository.save({
			id: "tu-existing",
			tenantId: "tenant-a",
			userId: existingUser.id,
			status: options.membership,
		});
	}
	const token = "token-invite";
	const record = {
		invitation: invitationFixture({
			tokenHash: `hash(${token})`,
			...options.invitation,
		}),
		assignment: {
			roleId: ownerRole.id,
			organizationIds: options.organizationIds ?? [],
		},
	};
	void invitationRepository.save(record);
	const accept = InvitationAcceptanceCreateUseCase({
		invitationRepository,
		invitationAcceptanceRepository: acceptanceBatches,
		tenantRepository,
		userRepository,
		tenantUserRepository,
		tenantUserRoleRepository,
		tenantUserOrganizationRepository,
		roleRepository,
		organizationRepository,
		sessionRepository,
		signInAttemptRepository,
		passwordHasher: new PrefixPasswordHasher(),
		tokenGenerator: new SequenceTokenGenerator(),
		tokenHasher: new PrefixTokenHasher(),
		idGenerator: new SequenceIdGenerator(),
		clock: new FixedClock("2027-01-01T00:00:00.000Z"),
	});
	return {
		accept,
		signInAttemptRepository,
		invitationRepository,
		acceptanceBatches,
		userRepository,
		tenantUserRepository,
		tenantUserRoleRepository,
		tenantUserOrganizationRepository,
		tokenInput: {
			token,
			name: "New Member",
			password: "new-password-1",
			displayLanguage: "en" as const,
		},
	};
};

describe("InvitationAcceptanceCreateUseCase", () => {
	it.each([
		{
			name: "an expired invitation",
			invitation: { expiresAt: "2026-12-31T00:00:00.000Z" },
			reason: "expired",
		},
		{
			name: "a used invitation",
			invitation: { usedAt: "2026-12-20T00:00:00.000Z" },
			reason: "used",
		},
		{
			name: "a cancelled invitation",
			invitation: { cancelledAt: "2026-12-20T00:00:00.000Z" },
			reason: "cancelled",
		},
	])("refuses $name", async ({ invitation, reason }) => {
		const { accept, tokenInput } = setup({ invitation });
		expect(await accept(tokenInput)).toEqual({ ok: false, error: { reason } });
	});

	it("accepts a valid invitation, creates the member and marks the invitation used", async () => {
		const {
			accept,
			acceptanceBatches,
			invitationRepository,
			userRepository,
			tenantUserRepository,
			tenantUserRoleRepository,
			tenantUserOrganizationRepository,
			tokenInput,
		} = setup({
			organizationIds: ["org-1"],
		});
		const saveSpies = [
			vi.spyOn(invitationRepository, "save"),
			vi.spyOn(userRepository, "save"),
			vi.spyOn(tenantUserRepository, "save"),
			vi.spyOn(tenantUserRoleRepository, "save"),
			vi.spyOn(tenantUserOrganizationRepository, "save"),
		];
		const result = await accept(tokenInput);
		expect(result.ok).toBe(true);
		expect(result.ok && result.value.user.displayLanguage).toBe("ja");
		expect(acceptanceBatches.calls).toHaveLength(1);
		expect(acceptanceBatches.calls[0]?.usedAt).toBe("2027-01-01T00:00:00.000Z");
		for (const saveSpy of saveSpies) expect(saveSpy).not.toHaveBeenCalled();
	});

	it("accepts an existing user without a password using the new password", async () => {
		const { accept, acceptanceBatches, tokenInput } = setup({
			withExistingUser: true,
			existingWithoutPassword: true,
		});
		const result = await accept({ ...tokenInput, password: "new-password-1" });
		expect(result.ok).toBe(true);
		expect(acceptanceBatches.calls).toHaveLength(1);
		expect(acceptanceBatches.calls[0]?.passwordUpdate).toMatchObject({
			userId: existingUser.id,
			passwordHash: "pw(new-password-1)",
		});
	});

	it("refuses a suspended membership in the tenant", async () => {
		const { accept, tokenInput } = setup({
			withExistingUser: true,
			membership: "suspended",
		});
		expect(await accept({ ...tokenInput, password: "known-password" })).toEqual(
			{ ok: false, error: { reason: "suspended_user" } },
		);
	});

	it("refuses an existing account given the wrong password", async () => {
		const { accept, tokenInput } = setup({ withExistingUser: true });
		expect(await accept({ ...tokenInput, password: "wrong-password" })).toEqual(
			{ ok: false, error: { reason: "password_mismatch" } },
		);
	});

	it("refuses an existing account for 15 minutes after five wrong passwords", async () => {
		const { accept, tokenInput } = setup({ withExistingUser: true });
		const wrong = { ...tokenInput, password: "wrong-password" };
		for (let attempt = 0; attempt < 5; attempt += 1)
			expect(await accept(wrong)).toEqual({
				ok: false,
				error: { reason: "password_mismatch" },
			});
		expect(await accept({ ...tokenInput, password: "known-password" })).toEqual(
			{
				ok: false,
				error: { reason: "too_many_sign_in_attempts" },
			},
		);
	});

	it("records the failure under the account email", async () => {
		const { accept, tokenInput, signInAttemptRepository } = setup({
			withExistingUser: true,
		});
		expect(
			signInAttemptRepository.states.get("invitee@example.com"),
		).toBeUndefined();
		await accept({ ...tokenInput, password: "wrong-password" });
		expect(
			signInAttemptRepository.states.get("invitee@example.com")?.failureCount,
		).toBe(1);
	});
});
