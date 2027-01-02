import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { RoleOrganization } from "../entity/roleOrganization";
import type { RolePermission } from "../entity/rolePermission";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { RoleGetUseCase } from "./roleGetUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "membership-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "role_permission",
			operations: ["view"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const roles: Role[] = [
	{ id: "role-a", tenantId: "tenant-a", name: "Example Role", kind: "custom" },
	{ id: "role-b", tenantId: "tenant-b", name: "Other Role", kind: "custom" },
];
class Roles implements RoleRepository {
	async findByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	async saveDefinition(): Promise<never> {
		throw new Error("not used by this test");
	}
	async findById(roleId: string) {
		return roles.find((role) => role.id === roleId) ?? null;
	}
	async save() {}
	async delete() {}
	async findPermissions(roleId: string): Promise<readonly RolePermission[]> {
		return roleId === "role-a"
			? [
					{
						id: "permission-a",
						roleId,
						permissionCode: "role_permission",
						operations: ["view"],
						visibleScope: "tenant",
					},
				]
			: [];
	}
	async findRoleOrganizations(roleId: string): Promise<RoleOrganization[]> {
		return roleId === "role-a"
			? [
					{
						id: "role-organization-a",
						tenantId: "tenant-a",
						roleId,
						organizationId: "organization-a",
					},
				]
			: [];
	}
	async findActiveMemberCountsByTenant() {
		return new Map([["role-a", 3]]);
	}
	async countAssignments(roleId: string) {
		return roleId === "role-a" ? 3 : 0;
	}
}

describe("RoleGetUseCase", () => {
	it("returns the role, permissions, organization ids, and member count", async () => {
		const result = await RoleGetUseCase({ roleRepository: new Roles() })({
			actor,
			roleId: "role-a",
		});
		expect(result).toEqual({
			ok: true,
			value: {
				role: {
					id: "role-a",
					name: "Example Role",
					kind: "custom",
					memberCount: 3,
				},
				permissions: [
					{
						permissionCode: "role_permission",
						operations: ["view"],
						visibleScope: "tenant",
					},
				],
				organizationIds: ["organization-a"],
			},
		});
	});
	it("rejects an unknown or other-tenant role as role_target_not_found", async () => {
		const getRole = RoleGetUseCase({ roleRepository: new Roles() });
		for (const roleId of ["role-b", "missing"]) {
			expect(await getRole({ actor, roleId })).toEqual({
				ok: false,
				error: { reason: "role_target_not_found" },
			});
		}
	});
});
