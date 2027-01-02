import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { UserListUseCase } from "./userListUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "actor",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "user_invitation",
			operations: ["view"],
			visibleScope: "organization",
			roleOrganizationIds: ["org-a"],
		},
	],
};
const users: User[] = [
	{
		id: "user-a",
		email: "a@example.com",
		name: "User A",
		displayLanguage: "en",
		passwordHash: null,
		accountKind: "member",
	},
	{
		id: "user-b",
		email: "b@example.com",
		name: "User B",
		displayLanguage: "en",
		passwordHash: null,
		accountKind: "member",
	},
];
const memberships: TenantUser[] = [
	{ id: "member-a", tenantId: "tenant-a", userId: "user-a", status: "active" },
	{ id: "member-b", tenantId: "tenant-a", userId: "user-b", status: "active" },
];

class Users implements UserRepository {
	async findById(id: string) {
		return users.find((user) => user.id === id) ?? null;
	}
	async findByEmail(email: string) {
		return users.find((user) => user.email === email) ?? null;
	}
	async save(user: User) {
		users.push(user);
	}
}
class TenantUsers implements TenantUserRepository {
	async findById(tenantId: string, id: string) {
		return (
			memberships.find((row) => row.tenantId === tenantId && row.id === id) ??
			null
		);
	}
	async findByUser(tenantId: string, userId: string) {
		return (
			memberships.find(
				(row) => row.tenantId === tenantId && row.userId === userId,
			) ?? null
		);
	}
	async findAllByUser(userId: string) {
		return memberships.filter((row) => row.userId === userId);
	}
	async findAllByTenant(tenantId: string) {
		return memberships.filter((row) => row.tenantId === tenantId);
	}
	async save() {}
}
class Roles implements RoleRepository {
	async findActiveMemberCountsByTenant(
		_tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		return new Map();
	}

	async findById() {
		return null;
	}
	async save() {}
	async delete() {}
	async findByTenant() {
		return [];
	}
	async findPermissions() {
		return [];
	}
	async findRoleOrganizations() {
		return [];
	}
	async countAssignments() {
		return 0;
	}
	async saveDefinition() {}
}
class TenantUserRoles implements TenantUserRoleRepository {
	async save() {}
	async findByTenant() {
		return [];
	}
	async findByTenantUser() {
		return [];
	}
	async replaceForTenantUser() {}
}
class TenantUserOrganizations implements TenantUserOrganizationRepository {
	async findByTenantUserIds(): Promise<never> {
		throw new Error("not used by this test");
	}
	async save() {}
	async findByTenant() {
		return [
			{
				id: "tuo-a",
				tenantId: "tenant-a",
				tenantUserId: "member-a",
				organizationId: "org-a",
			},
		];
	}
	async findByTenantUser(_tenantId: string, tenantUserId: string) {
		return tenantUserId === "member-a"
			? [
					{
						id: "tuo-a",
						tenantId: "tenant-a",
						tenantUserId,
						organizationId: "org-a",
					},
				]
			: [
					{
						id: "tuo-b",
						tenantId: "tenant-a",
						tenantUserId,
						organizationId: "org-b",
					},
				];
	}
	async replaceForTenantUser() {}
}

describe("UserListUseCase", () => {
	it("returns only rows in the actor visible organization scope", async () => {
		const result = await UserListUseCase({
			tenantUserRepository: new TenantUsers(),
			userRepository: new Users(),
			tenantUserRoleRepository: new TenantUserRoles(),
			tenantUserOrganizationRepository: new TenantUserOrganizations(),
			roleRepository: new Roles(),
		})({ actor });
		expect(result.ok && result.value.map((user) => user.id)).toEqual([
			"member-a",
		]);
	});
	it("returns not_granted when no row matches the view grant", async () => {
		const result = await UserListUseCase({
			tenantUserRepository: new TenantUsers(),
			userRepository: new Users(),
			tenantUserRoleRepository: new TenantUserRoles(),
			tenantUserOrganizationRepository: new TenantUserOrganizations(),
			roleRepository: new Roles(),
		})({ actor: { ...actor, grants: [] } });
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
