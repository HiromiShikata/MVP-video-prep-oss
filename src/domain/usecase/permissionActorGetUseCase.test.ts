import { describe, expect, it } from "vitest";
import type { PermissionGrant } from "../entity/permissionDecision";
import type { Tenant } from "../entity/tenant";
import type { User } from "../entity/user";
import { decidePermission } from "../entity/permissionDecision";
import { PermissionActorGetUseCase } from "./permissionActorGetUseCase";
import {
	InMemoryPermissionGrantRepository,
	InMemoryTenantRepository,
	InMemoryTenantUserRepository,
} from "./testDoubles";

const tenantA: Tenant = {
	id: "tenant-a",
	name: "A",
	status: "active",
	sourceMediaRetentionDays: 30,
	createdAt: "2026-12-01T00:00:00.000Z",
};
const member: User = {
	id: "user-1",
	email: "m@example.com",
	name: "M",
	displayLanguage: "ja",
	passwordHash: null,
	accountKind: "member",
};
const superAdmin: User = { ...member, accountKind: "superAdmin" };
const viewGrant: PermissionGrant = {
	roleKind: "custom",
	permissionCode: "style_guide",
	operations: ["view"],
	visibleScope: "tenant",
	roleOrganizationIds: [],
};

const setup = (
	membershipStatus: "active" | "suspended" | null,
	grants: readonly PermissionGrant[] = [viewGrant],
) => {
	const tenantRepository = new InMemoryTenantRepository();
	const tenantUserRepository = new InMemoryTenantUserRepository();
	void tenantRepository.save(tenantA);
	if (membershipStatus !== null) {
		void tenantUserRepository.save({
			id: "tu-1",
			tenantId: "tenant-a",
			userId: "user-1",
			status: membershipStatus,
		});
	}
	const permissionGrantRepository = new InMemoryPermissionGrantRepository(
		new Map([["tenant-a/tu-1", grants]]),
	);
	return PermissionActorGetUseCase({
		tenantRepository,
		tenantUserRepository,
		permissionGrantRepository,
	});
};

describe("PermissionActorGetUseCase", () => {
	it.each([
		{
			name: "a user with no membership in the tenant",
			user: member,
			status: null,
			reason: "not_a_member",
		},
		{
			name: "an unknown tenant",
			user: member,
			status: "active" as const,
			tenantId: "tenant-missing",
			reason: "tenant_not_found",
		},
	])("refuses $name", async ({ user, status, tenantId, reason }) => {
		const get = setup(status);
		expect(await get({ user, tenantId: tenantId ?? "tenant-a" })).toEqual({
			ok: false,
			error: { reason },
		});
	});

	it.each([
		{ name: "a granted view", operation: "view", allowed: true },
		{
			name: "an operation not in the grant",
			operation: "delete",
			allowed: false,
		},
	] as const)("decides $name", async ({ operation, allowed }) => {
		const result = await setup("active")({
			user: member,
			tenantId: "tenant-a",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) {
			return;
		}
		const decision = decidePermission(result.value, {
			permissionCode: "style_guide",
			operation,
			target: {
				tenantId: "tenant-a",
				organizationIds: [],
				createdByTenantUserId: null,
			},
		});
		expect(decision.allowed).toBe(allowed);
	});

	it("keeps a suspended member refused even though the user is a SuperAdmin", async () => {
		const result = await setup(
			"suspended",
			[],
		)({ user: superAdmin, tenantId: "tenant-a" });
		expect(result.ok).toBe(true);
		if (!result.ok) {
			return;
		}
		expect(
			decidePermission(result.value, {
				permissionCode: "style_guide",
				operation: "view",
				target: {
					tenantId: "tenant-a",
					organizationIds: [],
					createdByTenantUserId: null,
				},
			}),
		).toEqual({ allowed: false, reason: "suspended_user" });
	});

	it("lets a SuperAdmin without membership act on any tenant", async () => {
		const result = await setup(null)({
			user: superAdmin,
			tenantId: "tenant-a",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) {
			return;
		}
		expect(
			decidePermission(result.value, {
				permissionCode: "tenant_setting",
				operation: "edit",
				target: {
					tenantId: "tenant-a",
					organizationIds: [],
					createdByTenantUserId: null,
				},
			}),
		).toEqual({ allowed: true });
	});
});
