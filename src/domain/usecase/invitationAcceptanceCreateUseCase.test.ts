import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { Role } from "../entity/role";
import type { Tenant } from "../entity/tenant";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import { InvitationAcceptanceCreateUseCase } from "./invitationAcceptanceCreateUseCase";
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

const setup = (
	options: {
		invitation?: Parameters<typeof invitationFixture>[0];
		membership?: TenantUser["status"];
		withExistingUser?: boolean;
		organizationIds?: readonly string[];
	} = {},
) => {
	const invitationRepository = new InMemoryInvitationRepository();
	const tenantRepository = new InMemoryTenantRepository();
	const userRepository = new InMemoryUserRepository();
	const tenantUserRepository = new InMemoryTenantUserRepository();
	const roleRepository = new InMemoryRoleRepository();
	const organizationRepository = new InMemoryOrganizationRepository();
	const sessionRepository = new InMemorySessionRepository();
	void tenantRepository.save(tenant);
	void roleRepository.save(ownerRole);
	void organizationRepository.save(organization);
	if (options.withExistingUser) {
		void userRepository.save(existingUser);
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
		tenantRepository,
		userRepository,
		tenantUserRepository,
		tenantUserRoleRepository: new InMemoryTenantUserRoleRepository(),
		tenantUserOrganizationRepository:
			new InMemoryTenantUserOrganizationRepository(),
		roleRepository,
		organizationRepository,
		sessionRepository,
		passwordHasher: new PrefixPasswordHasher(),
		tokenGenerator: new SequenceTokenGenerator(),
		tokenHasher: new PrefixTokenHasher(),
		idGenerator: new SequenceIdGenerator(),
		clock: new FixedClock("2027-01-01T00:00:00.000Z"),
	});
	return {
		accept,
		invitationRepository,
		userRepository,
		tokenInput: {
			token,
			name: "New Member",
			password: "new-password-1",
			displayLanguage: "ja" as const,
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
		const { accept, invitationRepository, tokenInput } = setup({
			organizationIds: ["org-1"],
		});
		const result = await accept(tokenInput);
		expect(result.ok).toBe(true);
		const record = [...invitationRepository.records.values()][0];
		expect(record?.invitation.usedAt).toBe("2027-01-01T00:00:00.000Z");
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
});
