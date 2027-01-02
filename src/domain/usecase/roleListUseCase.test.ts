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
	aggregateCountCalls = 0;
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
	async findActiveMemberCountsByTenant(tenantId: string) {
		this.aggregateCountCalls += 1;
		return new Map(
			this.roles
				.filter((role) => role.tenantId === tenantId)
				.map((role) => [role.id, role.id === "custom" ? 2 : 1]),
		);
	}
	async countAssignments() {
		return 0;
	}
	async saveDefinition() {}
}

describe("RoleListUseCase", () => {
	it("lists owner and custom roles with their definitions", async () => {
		const rolesRepository = new Roles();
		const result = await RoleListUseCase({ roleRepository: rolesRepository })({
			actor,
		});
		expect(result.ok && result.value.map((role) => role.id)).toEqual([
			"custom",
			"owner",
		]);
		expect(result.ok && result.value).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ id: "custom", memberCount: 2 }),
				expect.objectContaining({ id: "owner", memberCount: 1 }),
			]),
		);
		expect(rolesRepository.aggregateCountCalls).toBe(1);
		expect(
			result.ok && result.value.find((role) => role.id === "custom"),
		).toMatchObject({ permissions: [{ permissionCode: "role_permission" }] });
	});
	it("shows zero members for a role the repository reports no members for", async () => {
		const rolesRepository = new Roles();
		rolesRepository.findActiveMemberCountsByTenant = async () =>
			new Map([["owner", 1]]);
		const result = await RoleListUseCase({ roleRepository: rolesRepository })({
			actor,
		});
		expect(result.ok && result.value).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ id: "custom", memberCount: 0 }),
				expect.objectContaining({ id: "owner", memberCount: 1 }),
			]),
		);
	});
	it("denies an actor without tenant role permission", async () => {
		const result = await RoleListUseCase({ roleRepository: new Roles() })({
			actor: { ...actor, grants: [] },
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
