import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import { RoleDeleteUseCase } from "./roleDeleteUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "role_permission",
			operations: ["delete"],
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
	];
	deleted = "";
	async findById(id: string) {
		return this.rows.find((row) => row.id === id) ?? null;
	}
	async save() {}
	async delete(id: string) {
		this.deleted = id;
	}
	async findByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async findPermissions() {
		return [];
	}
	async findRoleOrganizations() {
		return [];
	}
	async countAssignments(id: string) {
		return id === "custom" ? 1 : 0;
	}
	async saveDefinition() {}
}

describe("RoleDeleteUseCase", () => {
	it.each([
		{ roleId: "missing", reason: "role_target_not_found" },
		{ roleId: "owner", reason: "fixed_role" },
		{ roleId: "custom", reason: "role_in_use" },
	])("returns $reason", async ({ roleId, reason }) => {
		const result = await RoleDeleteUseCase({ roleRepository: new Roles() })({
			actor,
			roleId,
		});
		expect(result).toEqual({ ok: false, error: { reason } });
	});
	it("deletes an unused custom role and requires permission", async () => {
		const roles = new Roles();
		roles.countAssignments = async () => 0;
		const result = await RoleDeleteUseCase({ roleRepository: roles })({
			actor,
			roleId: "custom",
		});
		expect(result).toEqual({ ok: true, value: null });
		expect(roles.deleted).toBe("custom");
		const denied = await RoleDeleteUseCase({ roleRepository: roles })({
			actor: { ...actor, grants: [] },
			roleId: "custom",
		});
		expect(denied).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
