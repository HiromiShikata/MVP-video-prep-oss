import { describe, expect, it } from "vitest";
import type { PermissionGrant } from "../entity/permissionDecision";
import { permissionCodes, permissionDefinitions } from "../entity/permission";
import type { Tenant } from "../entity/tenant";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import { SessionSummaryGetUseCase } from "./sessionSummaryGetUseCase";

const user: User = {
	id: "user-a",
	email: "member@example.com",
	name: "Example User",
	displayLanguage: "en",
	passwordHash: null,
	accountKind: "member",
};
const tenantA: Tenant = {
	id: "tenant-a",
	name: "Example Tenant",
	status: "active",
	sourceMediaRetentionDays: 30,
	createdAt: "2026-01-01T00:00:00.000Z",
};
const tenantUsers: TenantUser[] = [
	{
		id: "membership-a",
		tenantId: tenantA.id,
		userId: user.id,
		status: "active",
	},
];
const grants: PermissionGrant[] = [
	{
		roleKind: "custom",
		permissionCode: "role_permission",
		operations: ["view", "edit"],
		visibleScope: "tenant",
		roleOrganizationIds: [],
	},
	{
		roleKind: "custom",
		permissionCode: "role_permission",
		operations: ["view"],
		visibleScope: "tenant",
		roleOrganizationIds: [],
	},
];
class TenantUsers implements TenantUserRepository {
	async findAllByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	async findById() {
		return null;
	}
	async findByUser() {
		return null;
	}
	async findAllByUser(userId: string) {
		return tenantUsers.filter((row) => row.userId === userId);
	}
	async save() {}
}
class Tenants implements TenantRepository {
	async findById(tenantId: string) {
		return tenantId === tenantA.id ? tenantA : null;
	}
	async findAll() {
		return [tenantA];
	}
	async save() {}
}
class PermissionGrants implements PermissionGrantRepository {
	async findByTenantUser() {
		return grants;
	}
}
const create = () =>
	SessionSummaryGetUseCase({
		tenantUserRepository: new TenantUsers(),
		tenantRepository: new Tenants(),
		permissionGrantRepository: new PermissionGrants(),
	});

describe("SessionSummaryGetUseCase", () => {
	it("returns the first active membership and deduplicated grants", async () => {
		const result = await create()({ user });
		expect(result).toMatchObject({
			ok: true,
			value: {
				user,
				tenant: { id: tenantA.id, name: tenantA.name },
				grantedPermissions: [
					{ permissionCode: "role_permission", operations: ["view", "edit"] },
				],
			},
		});
	});
	it("returns no tenant or permissions for a suspended-only member", async () => {
		tenantUsers[0] = {
			...(tenantUsers[0] as TenantUser),
			status: "suspended" as const,
		};
		const result = await create()({ user });
		expect(result).toMatchObject({
			ok: true,
			value: { tenant: null, grantedPermissions: [] },
		});
		tenantUsers[0] = {
			...(tenantUsers[0] as TenantUser),
			status: "active" as const,
		};
	});
	it("grants every defined operation to an owner", async () => {
		grants[0] = {
			...(grants[0] as PermissionGrant),
			roleKind: "owner" as const,
		};
		const result = await create()({ user });
		expect(result.ok && result.value.grantedPermissions).toEqual(
			permissionCodes.map((permissionCode) => ({
				permissionCode,
				operations: permissionDefinitions[permissionCode].operations,
			})),
		);
	});
	it("grants every permission to a SuperAdmin", async () => {
		const result = await create()({
			user: { ...user, accountKind: "superAdmin" },
		});
		expect(result.ok && result.value.grantedPermissions.length).toBe(7);
	});
});
