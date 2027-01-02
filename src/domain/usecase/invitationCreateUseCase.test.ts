import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import { InvitationCreateUseCase } from "./invitationCreateUseCase";
import {
	FixedClock,
	InMemoryInvitationRepository,
	InMemoryOrganizationRepository,
	InMemoryRoleRepository,
	PrefixTokenHasher,
	SequenceIdGenerator,
	SequenceTokenGenerator,
} from "./testDoubles";

const ownerActor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "tu-owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["view", "import", "invite", "suspend"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const customRole: Role = {
	id: "role-a",
	tenantId: "tenant-a",
	name: "Editor",
	kind: "custom",
};
const foreignRole: Role = {
	id: "role-b",
	tenantId: "tenant-b",
	name: "Editor",
	kind: "custom",
};
const ownOrganization: Organization = {
	id: "org-a",
	tenantId: "tenant-a",
	name: "Team",
	status: "active",
};
const foreignOrganization: Organization = {
	id: "org-b",
	tenantId: "tenant-b",
	name: "Team",
	status: "active",
};

const setup = () => {
	const roleRepository = new InMemoryRoleRepository();
	const organizationRepository = new InMemoryOrganizationRepository();
	void roleRepository.save(customRole);
	void roleRepository.save(foreignRole);
	void organizationRepository.save(ownOrganization);
	void organizationRepository.save(foreignOrganization);
	const invitationRepository = new InMemoryInvitationRepository();
	const create = InvitationCreateUseCase({
		invitationRepository,
		roleRepository,
		organizationRepository,
		idGenerator: new SequenceIdGenerator(),
		tokenGenerator: new SequenceTokenGenerator(),
		tokenHasher: new PrefixTokenHasher(),
		clock: new FixedClock("2026-12-31T00:00:00.000Z"),
	});
	return { create, invitationRepository };
};

describe("InvitationCreateUseCase", () => {
	it.each([
		{
			name: "a role of another tenant",
			roleId: "role-b",
			organizationIds: ["org-a"],
			reason: "role_not_found",
		},
		{
			name: "an organization of another tenant",
			roleId: "role-a",
			organizationIds: ["org-b"],
			reason: "organization_not_found",
		},
		{
			name: "an unknown role",
			roleId: "role-missing",
			organizationIds: [],
			reason: "role_not_found",
		},
	])("refuses $name", async ({ roleId, organizationIds, reason }) => {
		const { create, invitationRepository } = setup();
		const result = await create({
			actor: ownerActor,
			email: "new@example.com",
			roleId,
			organizationIds,
		});
		expect(result).toEqual({ ok: false, error: { reason } });
		expect(invitationRepository.records.size).toBe(0);
	});

	it("stores the invitation with a hashed token and returns the token once", async () => {
		const { create, invitationRepository } = setup();
		const result = await create({
			actor: ownerActor,
			email: "New@Example.com",
			roleId: "role-a",
			organizationIds: ["org-a", "org-a"],
		});
		expect(result.ok).toBe(true);
		const [record] = [...invitationRepository.records.values()];
		expect(record?.invitation.tokenHash).toBe("hash(token-1)");
		expect(record?.invitation.email).toBe("new@example.com");
		expect(record?.assignment).toEqual({
			roleId: "role-a",
			organizationIds: ["org-a"],
		});
	});

	it("refuses an actor whose grant does not cover the invite operation", async () => {
		const { create } = setup();
		const viewOnly: PermissionActor = {
			...ownerActor,
			grants: [
				{
					roleKind: "custom",
					permissionCode: "user_invitation",
					operations: ["view"],
					visibleScope: "tenant",
					roleOrganizationIds: [],
				},
			],
		};
		expect(
			await create({
				actor: viewOnly,
				email: "new@example.com",
				roleId: "role-a",
				organizationIds: [],
			}),
		).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
