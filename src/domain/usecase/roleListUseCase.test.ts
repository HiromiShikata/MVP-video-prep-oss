import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { RolePermission } from "../entity/rolePermission";
import type { RoleOrganization } from "../entity/roleOrganization";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { RoleListUseCase } from "./roleListUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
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
class Roles implements RoleRepository {
	roles: Role[] = [
		{ id: "owner", tenantId: "tenant-a", name: "Owner", kind: "owner" },
		{ id: "custom", tenantId: "tenant-a", name: "Editor", kind: "custom" },
		{ id: "super", tenantId: null, name: "SuperAdmin", kind: "superAdmin" },
	];
	async findById(id: string) {
		return this.roles.find((role) => role.id === id) ?? null;
	}
	async save() {}
	async delete() {}
	async findByTenant(tenantId: string) {
		return this.roles.filter((role) => role.tenantId === tenantId);
	}
	async findPermissions(roleId: string): Promise<readonly RolePermission[]> {
		return roleId === "custom"
			? [
					{
						id: "rp",
						roleId,
						permissionCode: "role_permission",
						operations: ["view"],
						visibleScope: "tenant",
					},
				]
			: [];
	}
	async findRoleOrganizations(): Promise<readonly RoleOrganization[]> {
		return [];
	}
	async countAssignments() {
		return 0;
	}
	async saveDefinition() {}
}

describe("RoleListUseCase", () => {
	it("lists owner and custom roles with their definitions", async () => {
		const result = await RoleListUseCase({ roleRepository: new Roles() })({
			actor,
		});
		expect(result.ok && result.value.map((role) => role.id)).toEqual([
			"custom",
			"owner",
		]);
		expect(
			result.ok && result.value.find((role) => role.id === "custom"),
		).toMatchObject({ permissions: [{ permissionCode: "role_permission" }] });
	});
	it("denies an actor without tenant role permission", async () => {
		const result = await RoleListUseCase({ roleRepository: new Roles() })({
			actor: { ...actor, grants: [] },
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
