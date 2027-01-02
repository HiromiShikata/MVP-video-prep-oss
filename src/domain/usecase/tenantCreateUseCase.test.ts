import { describe, expect, it } from "vitest";
import type { User } from "../entity/user";
import { TenantCreateUseCase } from "./tenantCreateUseCase";
import {
	FixedClock,
	InMemoryInvitationRepository,
	InMemoryRoleRepository,
	InMemoryTenantRepository,
	PrefixTokenHasher,
	SequenceIdGenerator,
	SequenceTokenGenerator,
} from "./testDoubles";

const superAdmin: User = {
	id: "user-sa",
	email: "sa@example.com",
	name: "SA",
	displayLanguage: "ja",
	passwordHash: null,
	accountKind: "superAdmin",
};
const member: User = { ...superAdmin, id: "user-m", accountKind: "member" };

const setup = () => {
	const tenantRepository = new InMemoryTenantRepository();
	const roleRepository = new InMemoryRoleRepository();
	const invitationRepository = new InMemoryInvitationRepository();
	const create = TenantCreateUseCase({
		tenantRepository,
		roleRepository,
		invitationRepository,
		idGenerator: new SequenceIdGenerator(),
		tokenGenerator: new SequenceTokenGenerator(),
		tokenHasher: new PrefixTokenHasher(),
		clock: new FixedClock("2026-12-31T00:00:00.000Z"),
	});
	return { create, tenantRepository, roleRepository, invitationRepository };
};

describe("TenantCreateUseCase", () => {
	it.each([{ name: "a member", requester: member, reason: "not_super_admin" }])(
		"refuses $name",
		async ({ requester, reason }) => {
			const { create } = setup();
			const result = await create({
				requester,
				name: "Client",
				sourceMediaRetentionDays: 30,
				ownerEmail: "owner@example.com",
			});
			expect(result).toEqual({ ok: false, error: { reason } });
		},
	);

	it.each([
		{
			name: "empty name",
			input: {
				name: " ",
				sourceMediaRetentionDays: 30,
				ownerEmail: "owner@example.com",
			},
			reason: "name_empty",
		},
		{
			name: "zero retention",
			input: {
				name: "Client",
				sourceMediaRetentionDays: 0,
				ownerEmail: "owner@example.com",
			},
			reason: "retention_days_not_positive_integer",
		},
		{
			name: "malformed owner email",
			input: {
				name: "Client",
				sourceMediaRetentionDays: 30,
				ownerEmail: "owner",
			},
			reason: "email_invalid",
		},
	])("refuses $name", async ({ input, reason }) => {
		const { create, tenantRepository } = setup();
		expect(await create({ requester: superAdmin, ...input })).toEqual({
			ok: false,
			error: { reason },
		});
		expect(tenantRepository.tenants.size).toBe(0);
	});

	it("creates the tenant, its Owner role and an owner invitation that stores only the token hash", async () => {
		const { create, tenantRepository, roleRepository, invitationRepository } =
			setup();
		const result = await create({
			requester: superAdmin,
			name: "Client",
			sourceMediaRetentionDays: 30,
			ownerEmail: "Owner@Example.com",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) {
			return;
		}
		expect(result.value.token).toBe("token-1");
		expect(tenantRepository.tenants.get(result.value.tenant.id)?.status).toBe(
			"active",
		);
		const ownerRole = [...roleRepository.roles.values()][0];
		expect(ownerRole?.kind).toBe("owner");
		const record = result.value.ownerInvitation;
		expect(record.invitation.tokenHash).toBe("hash(token-1)");
		expect(record.invitation.email).toBe("owner@example.com");
		expect(record.assignment).toEqual({
			roleId: ownerRole?.id,
			organizationIds: [],
		});
		expect(invitationRepository.records.size).toBe(1);
	});
});
