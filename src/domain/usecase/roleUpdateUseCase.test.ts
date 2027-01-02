import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import { RoleUpdateUseCase } from "./roleUpdateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "role_permission",
			operations: ["edit"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
class Roles implements RoleRepository {
	async findActiveMemberCountsByTenant(
		_tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		return new Map();
	}

	rows: Role[] = [
		{ id: "custom", tenantId: "tenant-a", name: "Editor", kind: "custom" },
		{ id: "owner", tenantId: "tenant-a", name: "Owner", kind: "owner" },
		{ id: "super", tenantId: null, name: "SuperAdmin", kind: "superAdmin" },
	];
	async findById(id: string) {
		return this.rows.find((row) => row.id === id) ?? null;
	}
	async save() {}
	async delete() {}
	async findByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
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
	async saveDefinition(role: Role) {
		this.rows = this.rows.map((row) => (row.id === role.id ? role : row));
	}
}
class Organizations implements OrganizationRepository {
	async findActiveMemberCountsByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	async findById() {
		return null;
	}
	async findByTenant() {
		return [];
	}
	async save() {}
}

describe("RoleUpdateUseCase", () => {
	it.each([
		{ roleId: "missing", reason: "role_target_not_found" },
		{ roleId: "owner", reason: "fixed_role" },
		{ roleId: "super", reason: "fixed_role" },
	])("returns $reason", async ({ roleId, reason }) => {
		const result = await RoleUpdateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
		})({ actor, roleId, name: "Updated" });
		expect(result).toEqual({ ok: false, error: { reason } });
	});
	it("validates the replacement permissions and performs the update", async () => {
		const result = await RoleUpdateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
		})({ actor, roleId: "custom", name: "Updated" });
		expect(result.ok && result.value).toMatchObject({ name: "Updated" });
		const denied = await RoleUpdateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
		})({ actor: { ...actor, grants: [] }, roleId: "custom", name: "Updated" });
		expect(denied).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
	it("rejects a replacement permission wider than the actor's grant", async () => {
		const limitedActor: PermissionActor = {
			...actor,
			grants: [
				...actor.grants,
				{
					roleKind: "custom",
					permissionCode: "user_invitation",
					operations: ["view"],
					visibleScope: "organization",
					roleOrganizationIds: ["org-a"],
				},
			],
		};
		const result = await RoleUpdateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
		})({
			actor: limitedActor,
			roleId: "custom",
			permissions: [
				{
					permissionCode: "user_invitation",
					operations: ["view"],
					visibleScope: "tenant",
				},
			],
			organizationIds: [],
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "wider_than_own_permission" },
		});
	});
});
